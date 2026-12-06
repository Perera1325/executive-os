from datetime import UTC, datetime
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..crud import to_dict
from ..db import get_db
from ..deps import audit, require
from ..models import Conversation, Message, PendingAction, User
from ..schemas import In
from ..security import limiter
from ..services import ai

router = APIRouter(prefix="/assistant", tags=["assistant"])


class MessageIn(In):
    text: Annotated[str, Field(min_length=1, max_length=2000)]
    conversation_id: Annotated[str, Field(min_length=32, max_length=32)] | None = None


def _conversation(db: Session, user: User, cid: str | None, first_text: str) -> Conversation:
    if cid:
        c = db.get(Conversation, cid)
        if not c or c.org_id != user.org_id or c.user_id != user.id:  # conversations are private to their user
            raise HTTPException(404, "Conversation not found")
        return c
    c = Conversation(org_id=user.org_id, user_id=user.id, title=first_text[:60])
    db.add(c)
    db.flush()
    return c


@router.post("/messages")
def send(body: MessageIn, request: Request, user: User = Depends(require("assistant", "w")),
         db: Session = Depends(get_db)):
    if not limiter.check(f"assistant:{user.id}", 30, 60):
        raise HTTPException(429, "Slow down a little")
    conv = _conversation(db, user, body.conversation_id, body.text)
    db.add(Message(org_id=user.org_id, conversation_id=conv.id, role="user", content=body.text))
    reply = ai.respond(db, user, body.text)
    db.add(Message(org_id=user.org_id, conversation_id=conv.id, role="assistant", content=reply.text))
    audit(db, user, "assistant.message", "conversations", conv.id,
          {"pending_action": reply.pending_action.kind if reply.pending_action else None}, request)
    db.commit()
    return {"conversation_id": conv.id, "reply": reply.text, "data": reply.data,
            "pending_action": to_dict(reply.pending_action) if reply.pending_action else None}


@router.get("/conversations")
def conversations(user: User = Depends(require("assistant", "r")), db: Session = Depends(get_db)):
    rows = db.scalars(select(Conversation).where(Conversation.user_id == user.id, Conversation.org_id == user.org_id)
                      .order_by(Conversation.created_at.desc()).limit(50))
    return [to_dict(c) for c in rows]


@router.get("/conversations/{cid}/messages")
def messages(cid: str, user: User = Depends(require("assistant", "r")), db: Session = Depends(get_db)):
    c = _conversation(db, user, cid, "")
    rows = db.scalars(select(Message).where(Message.conversation_id == c.id).order_by(Message.created_at))
    return [to_dict(x) for x in rows]


@router.get("/actions")
def pending(user: User = Depends(require("assistant", "r")), db: Session = Depends(get_db)):
    rows = db.scalars(select(PendingAction).where(PendingAction.user_id == user.id, PendingAction.org_id == user.org_id,
                                                  PendingAction.status == "pending")
                      .order_by(PendingAction.created_at.desc()))
    return [to_dict(a) for a in rows]


def _own_pending(db: Session, user: User, action_id: str) -> PendingAction:
    a = db.get(PendingAction, action_id)
    if not a or a.user_id != user.id or a.org_id != user.org_id or a.status != "pending":
        raise HTTPException(404, "No pending action")
    return a


@router.post("/actions/{action_id}/confirm")
def confirm(action_id: str, request: Request, user: User = Depends(require("assistant", "w")),
            db: Session = Depends(get_db)):
    a = _own_pending(db, user, action_id)
    try:
        message = ai.execute_action(db, user, a)
    except PermissionError as e:
        raise HTTPException(403, str(e)) from e
    audit(db, user, "assistant.action_confirmed", "pending_actions", a.id, {"kind": a.kind}, request)
    db.commit()
    return {"status": a.status, "message": message}


@router.post("/actions/{action_id}/cancel")
def cancel(action_id: str, request: Request, user: User = Depends(require("assistant", "w")),
           db: Session = Depends(get_db)):
    a = _own_pending(db, user, action_id)
    a.status, a.decided_at = "cancelled", datetime.now(UTC)
    audit(db, user, "assistant.action_cancelled", "pending_actions", a.id, request=request)
    db.commit()
    return {"status": a.status}

from __future__ import annotations

import pytest
from fastapi import HTTPException

from app.routes.reminders import _strict_bool
from app.services.chat_workflow_service import _is_cancel_confirmation, _is_send_confirmation
from app.services.task_intent_service import _wants_call_reminder, gmail_task_payload_hash


def test_gmail_confirmation_requires_exact_proposal_token() -> None:
    assert _is_send_confirmation("confirm A1B2C3", "A1B2C3")
    assert _is_send_confirmation("A1B2C3", "A1B2C3")
    assert not _is_send_confirmation("yes", "A1B2C3")
    assert not _is_send_confirmation("confirm A1B2C3 but do not send", "A1B2C3")
    assert not _is_send_confirmation("confirm FFFFFF", "A1B2C3")


@pytest.mark.parametrize("text", ["cancel", "do not send", "yes, don't send", "never proceed"])
def test_negative_confirmation_language_wins(text: str) -> None:
    assert _is_cancel_confirmation(text)


def test_json_booleans_do_not_accept_truthy_strings() -> None:
    assert _strict_bool(True, field="notify_by_call") is True
    assert _strict_bool(False, field="notify_by_call") is False
    with pytest.raises(HTTPException):
        _strict_bool("false", field="notify_by_call")


def test_model_cannot_enable_phone_calls_without_literal_user_intent() -> None:
    assert not _wants_call_reminder("remind me to call Surya tomorrow", True)
    assert _wants_call_reminder("call my phone to remind me tomorrow", False)
    assert not _wants_call_reminder("do not call me about this task", True)


def test_scheduled_gmail_approval_hash_binds_due_time_and_payload() -> None:
    payload = {"to": "user@example.com", "subject": "Hello", "body": "Hi"}
    approved = gmail_task_payload_hash(payload, "2026-08-02T10:00:00+00:00")
    assert approved != gmail_task_payload_hash(payload, "2026-08-02T11:00:00+00:00")
    assert approved != gmail_task_payload_hash({**payload, "body": "Changed"}, "2026-08-02T10:00:00+00:00")

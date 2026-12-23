from typing import Literal, Optional
from pydantic import BaseModel

LanguageCode = Literal["hi", "ta", "gu", "kn"]

CallOutcome = Literal[
    "No Answer",
    "Busy / Call Back",
    "Interested",
    "Not Interested",
    "Wrong Number",
    "Email Sent",
]


class TranslateRequest(BaseModel):
    language: LanguageCode


class CreateCallLogRequest(BaseModel):
    outcome: CallOutcome
    notes: str = ""
    follow_up_at: Optional[str] = None


class UpdateReminderRequest(BaseModel):
    status: Optional[Literal["pending", "done"]] = None
    due_at: Optional[str] = None


class UpdateLeadStatusRequest(BaseModel):
    status: Optional[Literal["green", "yellow", "red"]] = None


class LoginRequest(BaseModel):
    access_code: str


class ScrapeRunRequest(BaseModel):
    source: str = "gmaps"
    query: str = "businesses"
    city: str = "Bengaluru"
    max_leads: int = 30
    excluded_categories: Optional[list[str]] = None
    # "recheck" re-checks websites already saved; "all" finds new leads.
    mode: Literal["all", "recheck"] = "all"

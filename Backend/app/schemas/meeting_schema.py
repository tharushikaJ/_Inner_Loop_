from datetime import datetime
from typing import Literal
from zoneinfo import ZoneInfo

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator


MEETING_TIME_ZONE = ZoneInfo("Asia/Colombo")


class MeetingResponse(BaseModel):
    id: int
    meeting_title: str
    start_datetime: datetime
    end_datetime: datetime
    meeting_room_id: int | None = None
    meeting_minutes: str | None = None
    created_by: int | None = None
    attendee_user_ids: list[int] = Field(default_factory=list)
    accepted_attendee_count: int = 0
    current_user_attendance_status: str | None = None

    model_config = ConfigDict(from_attributes=True)


class MeetingCreate(BaseModel):
    meeting_title: str = Field(min_length=1, max_length=255)
    start_datetime: datetime
    end_datetime: datetime
    meeting_room_id: int | None = None
    meeting_minutes: str | None = None
    attendee_user_ids: list[int] = Field(default_factory=list)

    @field_validator("start_datetime", "end_datetime")
    @classmethod
    def to_meeting_local_time(cls, value: datetime) -> datetime:
        if value.tzinfo is None:
            return value
        return value.astimezone(MEETING_TIME_ZONE).replace(tzinfo=None)

    @model_validator(mode="after")
    def validate_time_range(self):
        if self.end_datetime <= self.start_datetime:
            raise ValueError("End time must be after start time")
        return self


class MeetingUpdate(MeetingCreate):
    pass


class MeetingAttendanceUpdate(BaseModel):
    attendance_status: Literal["Accepted", "Declined"]


class MeetingOptionsResponse(BaseModel):
    attendees: list[dict]
    rooms: list[dict]

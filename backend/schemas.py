"""Pydantic request/response schemas."""
from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

RainLevel = Literal["None", "Light", "Moderate", "Heavy", "Extreme"]


class PredictRequest(BaseModel):
    """Inputs for one day. Field names map to the dataset columns
    Temperature, Humidity, Is_Weekend and Rainfall_Intensity."""

    model_config = ConfigDict(
        extra="forbid",
        json_schema_extra={"example": {"temperature": 31.5, "humidity": 58, "is_weekend": True,
                                       "rainfall_intensity": "None"}},
    )

    temperature: float = Field(..., ge=-30, le=50, allow_inf_nan=False,
                               description="Air temperature in °C (training data covers about -5 to 43 °C).")
    humidity: float = Field(..., ge=0, le=100, allow_inf_nan=False, description="Relative humidity in %.")
    is_weekend: bool = Field(..., description="True for Saturday/Sunday.")
    rainfall_intensity: RainLevel = Field("None", description="Rainfall intensity level for the day.")

    def by_role(self) -> dict:
        return {
            "temperature": float(self.temperature),
            "humidity": float(self.humidity),
            "weekend": int(self.is_weekend),
            "rainfall": self.rainfall_intensity,
        }


class RetrainResponse(BaseModel):
    status: str
    trained_at: str
    training_seconds: float
    best_model: str
    models: list[dict]
    storage: dict
    note: str | None = None

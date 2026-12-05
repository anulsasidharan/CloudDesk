"""Agents and audit response shapes. Mirrors ``docs/API_CONTRACT.md`` (Agents, Audit)."""

from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, Field


class AgentInfo(BaseModel):
    name: str
    role: str
    description: str
    tools: list[str]
    runs: int
    avg_duration_ms: int
    last_run_at: datetime | None = None


class GraphNode(BaseModel):
    id: str
    label: str


class GraphEdge(BaseModel):
    source: str
    target: str
    label: str | None = None


class AgentGraph(BaseModel):
    nodes: list[GraphNode]
    edges: list[GraphEdge]


class AgentStats(BaseModel):
    runs_total: int
    runs_completed: int
    runs_failed: int
    avg_duration_ms: int
    total_tokens: int
    total_estimated_cost_usd: float


class AgentsResponse(BaseModel):
    agents: list[AgentInfo]
    graph: AgentGraph
    stats: AgentStats


class AuditLogOut(BaseModel):
    id: str
    actor: str
    actor_type: Literal["user", "agent", "system"]
    action: str
    resource_type: str
    resource_id: str
    details: dict[str, Any] = Field(default_factory=dict)
    request_id: str = ""
    created_at: datetime


class AuditPage(BaseModel):
    items: list[AuditLogOut]
    total: int
    page: int
    page_size: int

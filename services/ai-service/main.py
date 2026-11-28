from fastapi import FastAPI
from pydantic import BaseModel

app = FastAPI(title="DevPractice AI Service", version="0.1.0")


class HintRequest(BaseModel):
    problem_slug: str
    code: str
    policy_mode: str = "guided"
    user_question: str | None = None


class LogicEvalRequest(BaseModel):
    problem_slug: str
    explanation: str


@app.get("/health")
def health():
    return {"status": "ok"}


@app.post("/hint")
def generate_hint(req: HintRequest):
    if req.policy_mode == "strict":
        return {
            "hint": "[Strict Assessment Policy] Direct code patches are disabled. Inspect your boundary conditions and error status codes.",
            "policy_mode": req.policy_mode,
        }
    return {
        "hint": f"Review the control flow and return values in `{req.problem_slug}`.",
        "policy_mode": req.policy_mode,
    }


@app.post("/evaluate-logic")
def evaluate_logic(req: LogicEvalRequest):
    return {
        "passed": len(req.explanation.strip()) >= 20,
        "feedback": "Explanation received for architectural review.",
    }

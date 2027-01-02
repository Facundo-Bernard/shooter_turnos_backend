from pydantic import BaseModel, EmailStr, Field


class LoginSistemasRequest(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=1, max_length=128)


class VerificarTokenRequest(BaseModel):
    token: str = Field(..., min_length=10)

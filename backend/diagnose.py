import re


def explain(e: Exception) -> str:
    name = type(e).__name__
    if isinstance(e, KeyError):
        return f"Backend is missing the setting {e.args[0]}."
    if name == "ServerSelectionTimeoutError":
        return "Backend cannot reach the database. Check MONGO_URL and allow network access from anywhere (0.0.0.0/0) in MongoDB Atlas."
    if name == "OperationFailure":
        return "The database rejected the username or password in MONGO_URL."
    if name in ("InvalidURI", "ConfigurationError"):
        return "MONGO_URL is not a valid MongoDB connection string."
    if name == "ValueError" and "Fernet" in str(e):
        return "PASSWORD_ENC_KEY is not a valid key. It must be the same key used where the accounts were created."
    msg = re.sub(r"\S+://\S+", "[address hidden]", str(e))[:200]
    return f"Backend failed to start ({name}): {msg}"

MAX_LOGGED_LENGTH = 200


def one_line(text: str) -> str:
    # repr keeps one line, so a forged newline cannot fake a log entry
    return repr(text[:MAX_LOGGED_LENGTH])


def describe_cause(error: Exception) -> str:
    cause = error.__cause__
    if cause is None:
        cause = error
    return f"{type(cause).__name__} {one_line(str(cause))}"

from datetime import datetime, timedelta, timezone

# Brasília time has had no daylight saving since 2019
BRT = timezone(timedelta(hours=-3))


def tomorrow_at_10_brt() -> datetime:
    # the day follows the Brasília clock, so it holds late at night
    tomorrow = datetime.now(BRT) + timedelta(days=1)
    return tomorrow.replace(hour=10, minute=0, second=0, microsecond=0)


def brt_day_text(moment: datetime) -> str:
    return moment.astimezone(BRT).strftime("%d/%m/%Y")

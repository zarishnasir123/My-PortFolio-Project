def is_active_administrator(user):
    """
    Decide who gets tokens. SimpleJWT asks this at login and at every refresh.

    At login, user is None when the username or the password was wrong.
    """
    return user is not None and user.is_active and user.is_staff

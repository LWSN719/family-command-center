from django.urls import path

from .views import (
    Login,
    Logout,
    Me,
    Profiles,
    Register,
    SelectProfile,
    SetProfilePin,
    SwitchProfile,
)

urlpatterns = [
    path("register/", Register.as_view(), name="register"),
    # Step 1: the household's front door.
    path("login/", Login.as_view(), name="login"),
    path("logout/", Logout.as_view(), name="logout"),
    # Step 2: the profile picker. These three take the household session
    # header and no user token.
    path("profiles/", Profiles.as_view(), name="profiles"),
    path("profiles/<int:pk>/select/", SelectProfile.as_view(), name="profile-select"),
    path("profiles/<int:pk>/set-pin/", SetProfilePin.as_view(), name="profile-set-pin"),
    # Back to the picker without giving up the household.
    path("switch-profile/", SwitchProfile.as_view(), name="switch-profile"),
    path("me/", Me.as_view(), name="me"),
]

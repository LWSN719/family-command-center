from django.urls import path

from .views import Login, Logout, Me, Register

urlpatterns = [
    path("register/", Register.as_view(), name="register"),
    path("login/", Login.as_view(), name="login"),
    path("logout/", Logout.as_view(), name="logout"),
    path("me/", Me.as_view(), name="me"),
]

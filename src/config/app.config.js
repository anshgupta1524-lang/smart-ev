export const APP_CONFIG = {
  "name": "SmartEV",
  "tagline": "Your EV. Your Care. Your Control.",
  "emoji": "⚡",
  "icon": "Zap",
  "defaultTheme": "light",
  "defaultLoginRoute": "/owner/login"
};

export const AUTH_PROFILES = [
  {
    "key": "owner",
    "name": "Owner_c",
    "label": "EV Owner",
    "profileSlug": "owner",
    "authPage": {
      "subtitle": "Your EV. Your Care. Your Control.",
      "loginTitle": "Welcome back",
      "signupTitle": "Create your SmartEV account",
      "loginDescription": "Sign in to manage your vehicles, track services, and stay on top of maintenance.",
      "signupDescription": "Register to get full access to service booking, live tracking, and your digital service history."
    },
    "redirectAfterAuth": "/",
    "hasSignup": true,
    "altLinksLeadIn": null,
    "altLinks": []
  }
];

export const GENERIC_AUTH = {
  "loginTitle": "Welcome back",
  "signupTitle": "Create your SmartEV account",
  "loginDescription": "Sign in to manage your vehicles, track services, and stay on top of maintenance.",
  "signupDescription": "Register to get full access to service booking, live tracking, and your digital service history.",
  "redirectAfterAuth": "/"
};

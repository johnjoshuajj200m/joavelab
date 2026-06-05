import { FirebaseError } from "firebase/app";

/**
 * Turns Firebase Auth errors into short user-facing strings.
 */
export function mapFirebaseAuthError(err: unknown, fallback = "Something went wrong"): string {
  if (err instanceof FirebaseError) {
    switch (err.code) {
      case "auth/email-already-in-use":
        return "That email already has an account. Try signing in.";
      case "auth/invalid-email":
        return "Enter a valid email address.";
      case "auth/weak-password":
        return "Choose a stronger password (at least 6 characters).";
      case "auth/user-disabled":
        return "This account has been disabled.";
      case "auth/user-not-found":
      case "auth/wrong-password":
      case "auth/invalid-credential":
      case "auth/invalid-login-credentials":
        return "Incorrect email or password.";
      case "auth/too-many-requests":
        return "Too many attempts. Try again shortly.";
      case "auth/popup-closed-by-user":
        return "Sign-in popup was closed before finishing.";
      case "auth/cancelled-popup-request":
      case "auth/popup-blocked":
        return "Popup was blocked — allow popups for this site and try again.";
      case "auth/network-request-failed":
        return "Network error. Check your connection and try again.";
      default:
        break;
    }
  }
  return fallback;
}

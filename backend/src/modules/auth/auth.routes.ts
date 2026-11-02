import { Router } from "express";
import { authenticate, publicRoute } from "../../middleware/auth.middleware";
import * as authController from "./auth.controller";

const router = Router();

// Signing in: one page for every role
const signIn = publicRoute("signing in");
router.post("/login", signIn, authController.login); // the password…
router.post("/mfa/verify", signIn, authController.verifyMfa); // …then the authenticator code…
router.post("/mfa/recover", signIn, authController.recoverMfa); // …or a recovery code
router.post("/logout", signIn, authController.logout);

// Emailed links
const link = publicRoute("emailed link");
router.post("/password/forgot", link, authController.forgotPassword);
router.post("/password/reset", link, authController.resetPassword);
router.post("/invite/accept", link, authController.acceptInvite);

// Your own account (signed in, any role)
const own = publicRoute("your own account");
router.get("/me", own, authenticate, authController.me);
router.get("/mfa", own, authenticate, authController.mfaStatus);
router.post("/mfa/setup", own, authenticate, authController.startMfaSetup);
router.post("/mfa/enable", own, authenticate, authController.enableMfa);
router.post("/mfa/recovery-codes", own, authenticate, authController.regenerateRecoveryCodes);
router.post("/mfa/disable", own, authenticate, authController.disableMfa);

export default router;

import { adminAuth } from "../config/firebaseAdmin.js";

/* Verify Firebase ID tokens for protected API routes. */
const authMiddleware = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization || "";

    if (!authHeader.startsWith("Bearer ")) {
      return res.status(401).json({
        success: false,
        message: "Authentication required. Send Authorization: Bearer <Firebase ID token>.",
      });
    }

    const idToken = authHeader.slice(7).trim();
    if (!idToken) {
      return res.status(401).json({
        success: false,
        message: "Firebase ID token is missing.",
      });
    }

    const decodedToken = await adminAuth.verifyIdToken(idToken);
    req.user = {
      uid: decodedToken.uid,
      email: (decodedToken.email || "").trim(),
      name: decodedToken.name || decodedToken.email?.split("@")[0] || "Student",
      picture: decodedToken.picture || "",
    };

    console.log("Authenticated user:", req.user.email || req.user.uid);
    return next();
  } catch (error) {
    console.error("Firebase Authentication Error:", error.code || "unknown", error.message);
    return res.status(401).json({
      success: false,
      message: "Invalid or expired authentication token.",
    });
  }
};

/*
 * Admin allowlist:
 * - ADMIN_EMAILS supports one or more comma/semicolon separated emails.
 * - ADMIN_EMAIL is supported as a backwards-compatible single-email fallback.
 * Keep these values in backend/.env; never put them in frontend code.
 */
export const adminOnly = (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({ success: false, message: "Authentication required." });
  }

  const fromList = (process.env.ADMIN_EMAILS || "")
    .split(/[;,]/)
    .map((email) => email.trim().replace(/^['"]|['"]$/g, "").toLowerCase())
    .filter(Boolean);

  const legacySingleEmail = (process.env.ADMIN_EMAIL || "")
    .trim()
    .replace(/^['"]|['"]$/g, "")
    .toLowerCase();

  const allowedEmails = new Set([...fromList, ...(legacySingleEmail ? [legacySingleEmail] : [])]);
  const currentEmail = (req.user.email || "").trim().toLowerCase();

  if (!currentEmail || !allowedEmails.has(currentEmail)) {
    console.warn("[Admin Auth] Access denied: authenticated email did not match admin allowlist.", {
      emailPresent: Boolean(currentEmail),
      adminEmailsConfigured: fromList.length > 0,
      legacyAdminEmailConfigured: Boolean(legacySingleEmail),
    });
    return res.status(403).json({
      success: false,
      message: "Admin access required. Set ADMIN_EMAILS or ADMIN_EMAIL in backend/.env to the exact email used for Firebase admin login.",
    });
  }

  req.user.role = "admin";
  return next();
};

export const protect = authMiddleware;
export default authMiddleware;

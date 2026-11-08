import firebaseConfig from "../../firebase-applet-config.json";

type FirebaseLookupResponse = {
  users?: Array<{ localId?: string; disabled?: boolean; emailVerified?: boolean }>;
};

/** Validate the Firebase ID token and return the UID confirmed by Firebase Auth. */
export async function verifyFirebaseIdToken(request: Request): Promise<string | null> {
  const authorization = request.headers.get("Authorization") || "";
  const token = authorization.match(/^Bearer\s+(.+)$/i)?.[1]?.trim();
  if (!token || token.length > 8192) return null;

  const response = await fetch(
    "https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=" +
      encodeURIComponent(firebaseConfig.apiKey),
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Referer": "https://" + firebaseConfig.authDomain + "/",
      },
      body: JSON.stringify({ idToken: token }),
    }
  );
  if (!response.ok) return null;

  const data = await response.json() as FirebaseLookupResponse;
  const account = data.users?.[0];
  if (!account?.localId || account.disabled === true || account.emailVerified !== true) return null;
  return account.localId;
}

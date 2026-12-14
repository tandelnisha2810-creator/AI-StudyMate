import { auth } from "../config/firebase";


// ============================================================
// BACKEND API URL
// ============================================================

const API_URL = "http://localhost:5000";


// ============================================================
// GET FIREBASE TOKEN
// ============================================================

const getAuthToken = async () => {

  const firebaseUser = auth.currentUser;

  if (!firebaseUser) {
    throw new Error("You are not logged in.");
  }

  try {

    const token =
      await firebaseUser.getIdToken(true);

    if (!token) {
      throw new Error(
        "Authentication token not available."
      );
    }

    return token;

  } catch (error) {

    console.error(
      "Firebase Token Error:",
      error
    );

    throw new Error(
      "Authentication failed. Please login again."
    );
  }
};


// ============================================================
// GET MY PROFILE
// ============================================================

export const getMyProfile = async () => {

  try {

    const token =
      await getAuthToken();


    console.log(
      "Fetching profile from:",
      `${API_URL}/api/profile`
    );


    const response =
      await fetch(
        `${API_URL}/api/profile`,
        {
          method: "GET",

          headers: {
            Authorization:
              `Bearer ${token}`,

            "Content-Type":
              "application/json",
          },
        }
      );


    let data = {};

    try {

      data =
        await response.json();

    } catch {

      data = {};
    }


    console.log(
      "Profile API Response:",
      data
    );


    if (!response.ok) {

      throw new Error(
        data?.message ||
        "Failed to load profile."
      );
    }


    return data;

  } catch (error) {

    console.error(
      "Get Profile Error:",
      error
    );

    throw new Error(
      error.message ||
      "Failed to fetch profile."
    );
  }
};


// ============================================================
// UPDATE MY PROFILE
// ============================================================

export const updateMyProfile =
  async (name) => {

    try {

      const token =
        await getAuthToken();


      const response =
        await fetch(
          `${API_URL}/api/profile`,
          {
            method: "PUT",

            headers: {
              "Content-Type":
                "application/json",

              Authorization:
                `Bearer ${token}`,
            },

            body: JSON.stringify({
              name:
                name.trim(),
            }),
          }
        );


      let data = {};

      try {

        data =
          await response.json();

      } catch {

        data = {};
      }


      if (!response.ok) {

        throw new Error(
          data?.message ||
          "Failed to update profile."
        );
      }


      return data;

    } catch (error) {

      console.error(
        "Update Profile Error:",
        error
      );

      throw new Error(
        error.message ||
        "Failed to update profile."
      );
    }
  };
import User from "../models/User.js";
import { adminAuth } from "../config/firebaseAdmin.js";


// ==========================================
// GET CURRENT USER PROFILE
// ==========================================

export const getProfile = async (
  req,
  res
) => {
  try {

    // ==========================================
    // CHECK AUTHENTICATED USER
    // ==========================================

    if (!req.user || !req.user.uid) {
      return res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
    }


    // ==========================================
    // GET FIREBASE UID
    // ==========================================

    const firebaseUID =
      req.user.uid;


    console.log(
      "Loading profile for Firebase UID:",
      firebaseUID
    );


    // ==========================================
    // FIND USER IN MONGODB
    // ==========================================

    const user =
      await User.findOne({
        firebaseUID,
      }).select("-__v");


    // ==========================================
    // USER NOT FOUND
    // ==========================================

    if (!user) {

      return res.status(404).json({
        success: false,
        message: "User profile not found.",
      });
    }


    // ==========================================
    // RETURN PROFILE
    // ==========================================

    return res.status(200).json({

      success: true,

      user,

    });

  } catch (error) {

    console.error(
      "Get profile error:",
      error
    );


    return res.status(500).json({

      success: false,

      message:
        "Failed to fetch profile.",

    });
  }
};



// ==========================================
// UPDATE CURRENT USER PROFILE
// ==========================================

export const updateProfile = async (
  req,
  res
) => {

  try {

    // ==========================================
    // CHECK AUTHENTICATED USER
    // ==========================================

    if (!req.user || !req.user.uid) {

      return res.status(401).json({

        success: false,

        message:
          "Authentication required.",

      });
    }


    // ==========================================
    // GET FIREBASE UID
    // ==========================================

    const firebaseUID =
      req.user.uid;


    console.log(
      "Updating profile for Firebase UID:",
      firebaseUID
    );


    // ==========================================
    // GET NAME FROM REQUEST
    // ==========================================

    const { name } =
      req.body;


    // ==========================================
    // VALIDATE NAME
    // ==========================================

    if (
      !name ||
      typeof name !== "string" ||
      !name.trim()
    ) {

      return res.status(400).json({

        success: false,

        message:
          "Name is required.",

      });
    }


    // ==========================================
    // CLEAN NAME
    // ==========================================

    const cleanName =
      name.trim();


    // ==========================================
    // MINIMUM NAME LENGTH
    // ==========================================

    if (
      cleanName.length < 2
    ) {

      return res.status(400).json({

        success: false,

        message:
          "Name must contain at least 2 characters.",

      });
    }


    // ==========================================
    // MAXIMUM NAME LENGTH
    // ==========================================

    if (
      cleanName.length > 50
    ) {

      return res.status(400).json({

        success: false,

        message:
          "Name cannot exceed 50 characters.",

      });
    }


    // ==========================================
    // FIND USER IN MONGODB
    // ==========================================

    const user =
      await User.findOne({
        firebaseUID,
      });


    // ==========================================
    // USER NOT FOUND
    // ==========================================

    if (!user) {

      return res.status(404).json({

        success: false,

        message:
          "User profile not found.",

      });
    }


    // ==========================================
    // UPDATE MONGODB NAME
    // ==========================================

    user.name =
      cleanName;


    await user.save();


    // ==========================================
    // UPDATE FIREBASE DISPLAY NAME
    // ==========================================

    try {

      await adminAuth.updateUser(
        firebaseUID,
        {
          displayName:
            cleanName,
        }
      );

    } catch (firebaseError) {

      console.error(
        "Firebase display name update error:",
        firebaseError
      );

      // MongoDB update already succeeded.
      // We don't fail the whole request here.
    }


    // ==========================================
    // RETURN UPDATED USER
    // ==========================================

    const updatedUser =
      await User.findOne({
        firebaseUID,
      }).select("-__v");


    return res.status(200).json({

      success: true,

      message:
        "Profile updated successfully.",

      user:
        updatedUser,

    });

  } catch (error) {

    console.error(
      "Update profile error:",
      error
    );


    return res.status(500).json({

      success: false,

      message:
        "Failed to update profile.",

    });
  }
};
import mongoose from "mongoose";

// ==========================================
// CONNECT TO MONGODB ATLAS
// ==========================================

const connectDB = async () => {
  try {
    // --------------------------------------
    // Check MongoDB URI
    // --------------------------------------

    if (!process.env.MONGO_URI) {
      throw new Error(
        "MONGO_URI is missing in .env file."
      );
    }

    // --------------------------------------
    // Connect MongoDB
    // --------------------------------------

    const connection =
      await mongoose.connect(
        process.env.MONGO_URI
      );

    console.log(
      "MongoDB Atlas connected successfully"
    );

    console.log(
      `Database: ${connection.connection.name}`
    );
  } catch (error) {
    console.error(
      "MongoDB connection failed:"
    );

    console.error(
      error.message
    );

    process.exit(1);
  }
};

export default connectDB;
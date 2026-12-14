import mongoose from "mongoose";

const connectDB = async () => {
  try {
    const connection = await mongoose.connect(
      process.env.MONGO_URI
    );

    console.log(
      "MongoDB Atlas connected successfully"
    );

    console.log(
      "Database:",
      connection.connection.name
    );

    console.log(
      "MongoDB Host:",
      connection.connection.host
    );
  } catch (error) {
    console.error(
      "MongoDB connection failed:",
      error.message
    );

    process.exit(1);
  }
};

export default connectDB;
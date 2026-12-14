import express from "express";

import {
  createChat,
  getChats,
  getChat,
  sendMessage,
  renameChat,
  deleteChat,
} from "../controllers/chatController.js";

import { protect } from "../middleware/authMiddleware.js";

const router = express.Router();


/*
==================================================
ALL CHAT ROUTES REQUIRE LOGIN
==================================================
*/

router.use(protect);


/*
CREATE CHAT
POST /api/chat
*/

router.post("/", createChat);


/*
GET ALL CHATS
GET /api/chat
*/

router.get("/", getChats);


/*
SEND MESSAGE
POST /api/chat/message
*/

router.post("/message", sendMessage);


/*
RENAME CHAT
PATCH /api/chat/:chatId
*/

router.patch("/:chatId", renameChat);


/*
GET SINGLE CHAT
GET /api/chat/:chatId
*/

router.get("/:chatId", getChat);


/*
DELETE CHAT
DELETE /api/chat/:chatId
*/

router.delete("/:chatId", deleteChat);


export default router;
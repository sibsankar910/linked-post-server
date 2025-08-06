import mongoose, { Schema } from "mongoose";

const savedPostSchema = new Schema({
    postId: {
        type: mongoose.Types.ObjectId,
        ref: "Posts",
        required: true
    },
    savedBy: {
        type: mongoose.Types.ObjectId,
        ref: "Users",
        required: true
    }
}, { timestamps: true })

export const SavedPost = mongoose.model("SavedPost", savedPostSchema)
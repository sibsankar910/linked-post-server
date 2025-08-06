import mongoose, { Schema } from "mongoose";

const postSchema = new Schema({
    creator: {
        type: mongoose.Types.ObjectId,
        ref: "Users",
        required: true
    },
    content: {
        type: Object,
        required: true
    },
    tagList: {
        type: Array
    },
    uploadStatus: {
        type: String,
        default: "public",
        required: true
    },
    totalLikes: {
        type: Number,
        default: 0
    }
}, { timestamps: true })

export const Post = mongoose.model('Post', postSchema)
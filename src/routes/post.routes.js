import { Router } from "express";
import { checkLike, createLike, removeLike } from "../controllers/like.controller.js";
import { verifyJwt } from "../middlewares/auth.middleware.js";
import { createPost, getPost, getPostList, getSavedpostList, getUserPostList, removePost, removeSave, savePost, updatePost } from "../controllers/post.controller.js";

const router = Router();

// post routes
router.route('/create').post(verifyJwt, createPost);
router.route('/update').post(verifyJwt, updatePost);
router.route('/delete').post(verifyJwt, removePost);
router.route('/:postId').get(getPost);

// Like routes
router.route('/create-like').post(verifyJwt, createLike);
router.route('/remove-like').post(verifyJwt, removeLike);
router.route('/check-like/:blogId').get(verifyJwt, checkLike);

// save routes
router.route('/create-save/:postId').post(verifyJwt, savePost);
router.route('/remove-save/:postId').post(verifyJwt, removeSave);

router.route('/get-saved-post').post(verifyJwt, getSavedpostList);

router.route('/post-list').post(getPostList);

router.route('/user-posts').post(getUserPostList)



export default router;
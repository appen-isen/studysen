import { postImageRatio } from "@/utils/postImage";

describe("post image frame", () => {
    it("keeps the real ratio of ordinary images", () => {
        expect(postImageRatio(4 / 3)).toBeCloseTo(4 / 3);
        expect(postImageRatio(1, true)).toBe(1);
    });

    it("waits in 16:9 until the image is loaded", () => {
        expect(postImageRatio(undefined)).toBeCloseTo(16 / 9);
    });

    it("crops very tall posters in the feed, less in the detail page", () => {
        const poster = 1080 / 1920; // 9:16
        expect(postImageRatio(poster)).toBeCloseTo(4 / 5);
        expect(postImageRatio(poster, true)).toBeCloseTo(9 / 16);
        expect(postImageRatio(1 / 3, true)).toBeCloseTo(9 / 16);
    });

    it("never turns a wide banner into a thin strip", () => {
        expect(postImageRatio(4)).toBe(2);
        expect(postImageRatio(4, true)).toBe(2);
    });
});

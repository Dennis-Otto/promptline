import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  ATOMM_STORE,
  atommAddress,
  atommLink,
  PICTURE_SIDE,
  pictureAddress,
  signInAddress,
} from "../src/main/atomm.ts";

describe("a link of Atomm", () => {
  it("names a project or a design by its number, as the user pastes it", () => {
    const box = {
      kind: "project",
      id: 1234,
      page: "https://www.atomm.com/project/1234",
    };
    for (const link of [
      "https://www.atomm.com/project/1234-a-test-box",
      "  https://atomm.com/project/1234  ",
      "http://www.atomm.com/project/1234",
      "HTTPS://WWW.ATOMM.COM/project/1234-a-test-box?from=home#top",
      "www.atomm.com/project/1234",
      "atomm.com/de/project/1234-eine-kiste/",
      "https://www.atomm.com/zh-hans/projects/1234",
    ]) {
      assert.deepEqual(atommLink(link), box, link);
    }
    assert.deepEqual(atommLink("https://www.atomm.com/design/77-a-motif"), {
      kind: "design",
      id: 77,
      page: "https://www.atomm.com/design/77",
    });
  });

  it("is none for another site, another page or a link that isn't one", () => {
    for (const link of [
      "https://www.atomm.com/",
      "https://www.atomm.com/project/",
      "https://www.atomm.com/project/0",
      "https://www.atomm.com/project/12/comments",
      "https://www.atomm.com/blog/12-news",
      "https://studio.atomm.com/project/12",
      "https://atomm.com.example.test/project/12",
      "https://www.atomm.com:8443/project/12",
      "https://someone:secret@www.atomm.com/project/12",
      "ftp://www.atomm.com/project/12",
      "https://[::1/project/12",
    ]) {
      assert.equal(atommLink(link), null, link);
    }
  });
});

describe("an address of a picture or a file of Atomm", () => {
  it("is one over https on a host of Atomm or xTool, or in Atomm's store", () => {
    for (const address of [
      "https://storage-public.atomm.com/a/b.jpg",
      "https://image-res.xtool.com/a/b.jpg",
      "https://atomm.com/a.png",
      `https://${ATOMM_STORE}/atomm-resource-private/a.xs?X-Amz-Signature=1`,
    ]) {
      assert.equal(atommAddress(address)?.toString(), address, address);
    }
    for (const address of [
      "http://storage-public.atomm.com/a/b.jpg",
      "https://storage-public.atomm.com.example.test/a.jpg",
      "https://evilatomm.com/a.jpg",
      "https://other.r2.cloudflarestorage.com/atomm-resource-private/a.xs",
      "https://user@storage-public.atomm.com/a.jpg",
      "https://storage-public.atomm.com:444/a.jpg",
      "file:///C:/a.jpg",
      "no address",
    ]) {
      assert.equal(atommAddress(address), null, address);
    }
  });

  it("asks for a picture as a JPEG of a size, from the host that makes it", () => {
    const query = `?x-oss-process=image/resize,m_lfit,w_${PICTURE_SIDE},h_${PICTURE_SIDE},limit_1/format,jpg/auto-orient,1`;
    assert.equal(
      pictureAddress("https://storage-public.atomm.com/x/a.webp?old=1"),
      `https://storage-public.atomm.com/x/a.webp${query}`,
    );
    assert.equal(
      pictureAddress("https://image-res.xtool.com/x/a.jpg"),
      `https://image-res.atomm.com/x/a.jpg${query}`,
    );
    assert.equal(
      pictureAddress("https://storage-us.atomm.com/x/a.png"),
      `https://image-res.atomm.com/x/a.png${query}`,
    );
    assert.equal(pictureAddress(`https://${ATOMM_STORE}/a.png`), null);
    assert.equal(pictureAddress("https://pictures.example.test/a.png"), null);
  });
});

describe("the window of the sign-in at Atomm", () => {
  it("shows Atomm, xTool and the accounts of xTool's sign-in, over https alone", () => {
    for (const address of [
      "https://www.atomm.com/project/1",
      "https://passport.xtool.com/#/login",
      "https://accounts.google.com/o/oauth2/auth",
      "https://appleid.apple.com/auth/authorize",
      "https://www.facebook.com/dialog/oauth",
    ]) {
      assert.equal(signInAddress(address), true, address);
    }
    for (const address of [
      "http://www.atomm.com/",
      "https://www.example.test/",
      "https://www.youtube.com/watch?v=1",
      "javascript:alert(1)",
    ]) {
      assert.equal(signInAddress(address), false, address);
    }
  });
});

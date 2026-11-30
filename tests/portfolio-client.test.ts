import { test } from "node:test";
import assert from "node:assert/strict";
import { api } from "../apps/portfolio/src/lib/api.ts";

test("studio media uploads send CSRF without overriding the multipart boundary", async (context) => {
  const image = new File(["image bytes"], "image.png", { type: "image/png" });
  context.mock.method(
    globalThis,
    "fetch",
    async (path: string, options: RequestInit) => {
      assert.equal(path, "/api/admin/media");
      assert.equal(options.method, "POST");
      const headers = new Headers(options.headers);
      assert.equal(headers.get("X-CSRF-Token"), "studio-session-csrf");
      assert.equal(headers.has("Content-Type"), false);
      assert.ok(options.body instanceof FormData);
      assert.equal(options.body.get("image"), image);
      return Response.json(
        { id: "uploaded-image", url: "/media/image.png" },
        { status: 201 },
      );
    },
  );
  assert.equal(
    (await api.uploadMedia(image, "studio-session-csrf")).id,
    "uploaded-image",
  );
});

import { describe, expect, it } from "vitest";
import { FacebookPublisher } from "../../src/modules/publish/providers/facebook.publisher.js";
import { InstagramPublisher } from "../../src/modules/publish/providers/instagram.publisher.js";
import { decryptToken, encryptToken } from "../../src/modules/publish/token-crypto.util.js";

describe("Social Auto-Publishing (Meta Graph API)", () => {
  it("encrypts and decrypts access tokens with AES-256-GCM", () => {
    const secret = "test-secret-key-at-least-32-characters-long";
    const raw = "EAA_TEST_PAGE_ACCESS_TOKEN_1234567890";
    const encrypted = encryptToken(raw, secret);

    expect(encrypted).not.toContain(raw);
    expect(encrypted.split(".")).toHaveLength(3);
    expect(decryptToken(encrypted, secret)).toBe(raw);
  });

  it("publishes multi-photo post with native Facebook scheduling when >= 10 minutes ahead", async () => {
    const calls: Array<{ url: string; body?: Record<string, unknown> }> = [];
    let photoCounter = 0;

    const mockFetch: typeof fetch = async (input, init) => {
      const url = String(input);
      const body = init?.body
        ? (JSON.parse(String(init.body)) as Record<string, unknown>)
        : undefined;
      calls.push({ url, body });

      if (url.endsWith("/photos")) {
        photoCounter++;
        return new Response(JSON.stringify({ id: `photo_${photoCounter}` }), {
          status: 200,
        });
      }
      if (url.endsWith("/feed")) {
        return new Response(JSON.stringify({ id: "page123_post999" }), {
          status: 200,
        });
      }
      return new Response("{}", { status: 404 });
    };

    const publisher = new FacebookPublisher();
    const futureDate = new Date(Date.now() + 3600_000);
    const res = await publisher.publish(
      {
        externalAccountId: "page123",
        accessToken: "token_fb",
        caption: "Truyện tranh Pengu test",
        imageUrls: [
          "https://example.supabase.co/storage/v1/object/public/assets/slide-1.png",
          "https://example.supabase.co/storage/v1/object/public/assets/slide-2.png",
        ],
        scheduledAt: futureDate,
      },
      mockFetch,
    );

    expect(res.remotePostId).toBe("page123_post999");
    expect(res.nativeScheduled).toBe(true);
    expect(calls).toHaveLength(3);
    expect(calls[2].body?.published).toBe(false);
    expect(typeof calls[2].body?.scheduled_publish_time).toBe("number");
  });

  it("publishes Instagram Carousel and fetches permalink", async () => {
    let mediaSeq = 0;
    const mockFetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url.endsWith("/media")) {
        mediaSeq++;
        return new Response(JSON.stringify({ id: `ig_container_${mediaSeq}` }), {
          status: 200,
        });
      }
      if (url.includes("fields=status_code")) {
        return new Response(JSON.stringify({ status_code: "FINISHED" }), {
          status: 200,
        });
      }
      if (url.endsWith("/media_publish")) {
        return new Response(JSON.stringify({ id: "ig_post_777" }), {
          status: 200,
        });
      }
      if (url.includes("fields=permalink")) {
        return new Response(
          JSON.stringify({ permalink: "https://www.instagram.com/p/ABC123/" }),
          { status: 200 },
        );
      }
      return new Response("{}", { status: 404 });
    };

    const publisher = new InstagramPublisher();
    const res = await publisher.publish(
      {
        externalAccountId: "ig_user_1",
        accessToken: "token_ig",
        caption: "Carousel Pengu",
        imageUrls: [
          "https://example.supabase.co/storage/v1/object/public/assets/s1.png",
          "https://example.supabase.co/storage/v1/object/public/assets/s2.png",
        ],
      },
      mockFetch,
    );

    expect(res.remotePostId).toBe("ig_post_777");
    expect(res.remoteUrl).toBe("https://www.instagram.com/p/ABC123/");
    expect(res.metadata?.uploadedSlides).toBe(2);
  });
});

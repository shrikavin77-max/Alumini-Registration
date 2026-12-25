export default {
  devIndicators: false,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "no-referrer" },
          {
            key: "Content-Security-Policy",
            value: "frame-ancestors 'none'; object-src 'none'; base-uri 'self'",
          },
        ],
      },
      {
        source: "/skcet.png",
        headers: [{ key: "Cache-Control", value: "public,max-age=86400" }],
      },
    ];
  },
  distDir:
    process.env.BROWSER_TEST === "1" ? ".next-test" :
    process.env.SKCET_LOCAL_BUILD === "1"
      ? ".next-practice"
      : process.env.SKCET_DESKTOP_DEV === "1"
        ? ".next/desktop"
        : process.env.SKCET_EMPTY === "yes"
          ? ".next-empty"
          : ".next",
};

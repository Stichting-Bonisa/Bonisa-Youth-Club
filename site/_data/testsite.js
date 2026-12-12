// The test site (bonisa-youth-club.hugoreijersen.workers.dev) is built with the
// Cloudflare build variable TESTSITE=aan. It then shows every form (online
// payment on, with the Mollie test key) and is hidden from search engines.
// jongerenzang.nl is a second Worker without that variable. docs/livegang.md
export default function () {
  return process.env.TESTSITE === "aan";
}

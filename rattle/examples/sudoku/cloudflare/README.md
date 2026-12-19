# Cloudflare demo

A Worker serves the [shared page](../ui/page.rs) and routes each solve to its own binary through a private [VPC Service](https://developers.cloudflare.com/workers-vpc/get-started/). Both services use one Cloudflare Tunnel on the same Linux host. Race includes the round trip. Benchmark shows the time each server records inside its solve loop.

## Local checks

Start [both servers](../README.md#run-locally). In `rattle/examples/sudoku`, use Node 22:

```sh
node --test tools/*.test.mjs
node cloudflare/build.mjs --preview
npx --yes wrangler@4.176.0 deploy --dry-run --config dist/wrangler.json
```

Preview uses reserved `.invalid` URLs and fixture IDs. The integration tests route Worker calls to the two local ports and check each answer. Wrangler checks the bundle and binding declarations. `dist/assets/` contains the page, social card, CSV and response headers. The build computes the script hash from the embedded page.

## Configure the site

1. Run the release binaries on an x86-64-v3 Linux machine. Verify each `/info` response on loopback.
2. Connect a dedicated Cloudflare Tunnel on that machine. Create two HTTP VPC Services on `127.0.0.1`: Rust on **8081** and Rattle on **8080**. Keep both listeners private.
3. Choose an unused hostname in an active Cloudflare zone. Set `DEMO_URL` to its HTTPS origin. The build uses this hostname for the [custom domain](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/), canonical URL and social card. Set `RUST_ID` and `RATTLE_ID` to distinct VPC Service UUIDs. Set `SOURCE_URL` to the project's HTTPS directory ending in `/tree/<revision>/rattle/examples/sudoku`. Omit trailing slashes.
4. Run `node cloudflare/build.mjs --release`. Inspect `dist/assets/index.html` and rerun the Wrangler dry run. Verify the binding names, the source revision, canonical URL and preview image.
5. At release approval, use Wrangler with `dist/wrangler.json` to attach the custom domain. Cloudflare provisions DNS and TLS for the hostname.

The public API accepts the seven displayed boards, 1, 10 or 100 attempts, and one attempt in Bug hunt. The rate limit allows 36 requests per engine and client IP per minute per Cloudflare location. Each solve response uses `Cache-Control: no-store`.

## Free plan capacity

[Workers Free](https://developers.cloudflare.com/workers/platform/pricing/) includes 100,000 dynamic requests per day per account and 10 ms of Worker CPU per invocation. Cloudflare serves static assets separately. A race uses two dynamic requests. Marathon uses fourteen. [Workers VPC](https://developers.cloudflare.com/workers-vpc/) is free during beta. Budget the Linux machine separately and monitor capacity on both services.

## Verify and roll back

Try Race, Benchmark, Bug hunt with the switches reversed, and Marathon. Check six valid pairs and one joint refusal in Marathon. Verify the preview card, source, method and CSV links. Monitor Worker errors, 429s, tunnel health and response times. If either engine fails, restore the previous Worker version and its matching pair of binaries. For a first release, disable the Worker route until both engines pass.

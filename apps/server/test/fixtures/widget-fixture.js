// Server test fixture standing in for the built widget bundle (packages/widget/dist/iqaptcha.js).
// The real bundle is exercised by packages/widget tests and the root `bun run verify` build step.
customElements.define('iq-captcha-test-fixture', class extends HTMLElement {});

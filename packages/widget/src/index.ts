import { IQCaptchaElement, IQ_CAPTCHA_TAG } from './iq-captcha';

export { IQCaptchaElement, IQ_CAPTCHA_TAG };

declare global {
  interface HTMLElementTagNameMap {
    'iq-captcha': IQCaptchaElement;
  }
}

if (typeof customElements !== 'undefined' && !customElements.get(IQ_CAPTCHA_TAG)) {
  customElements.define(IQ_CAPTCHA_TAG, IQCaptchaElement);
}

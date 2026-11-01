/**
 * Local native modules that aren't npm packages.
 *
 * bodhira-screen-shield (security: not in legacy): iOS TurboModule reporting
 * screen capture and screenshots for <ScreenShield>. Android doesn't need it
 * (MainActivity sets FLAG_SECURE), so it's not linked there.
 */
module.exports = {
  dependencies: {
    'bodhira-screen-shield': {
      root: `${__dirname}/modules/screen-shield`,
      platforms: { android: null },
    },
  },
};

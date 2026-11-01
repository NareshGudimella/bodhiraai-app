# Local TurboModule (security: not in legacy): iOS screen-capture state and
# screenshot events for <ScreenShield>. Linked through react-native.config.js.
require "json"

package = JSON.parse(File.read(File.join(__dir__, "package.json")))

Pod::Spec.new do |s|
  s.name         = "BodhiraScreenShield"
  s.version      = package["version"]
  s.summary      = package["description"]
  s.homepage     = "https://bodhiraai.com"
  s.license      = package["license"]
  s.authors      = "Bodhira"
  s.platforms    = { :ios => min_ios_version_supported }
  # Local pod: CocoaPods ignores the source of a :path dependency.
  s.source       = { :git => "https://bodhiraai.com/local/screen-shield.git", :tag => s.version.to_s }
  s.source_files = "ios/**/*.{h,m,mm}"

  install_modules_dependencies(s)
end

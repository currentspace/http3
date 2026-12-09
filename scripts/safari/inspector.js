/* Run with macOS JavaScript for Automation on the disposable Safari runner. */
/* global Application, ObjC, $, delay, run */
// eslint-disable-next-line no-unused-vars
function run() {
  ObjC.import('CoreGraphics');
  const system = Application('System Events');
  const safari = system.applicationProcesses.byName('Safari');
  safari.frontmost = true;
  system.keystroke('i', { using: ['command down', 'option down'] });
  delay(1);
  const front = safari.windows.at(0);
  const elements = front.entireContents();
  const tab = elements.find(element => {
    const role = element.role();
    if (!['AXRadioButton', 'AXTab', 'AXButton'].includes(role)) return false;
    return element.name() === 'Network' || element.description() === 'Network';
  });
  if (!tab) throw new Error('Web Inspector Network tab unavailable to accessibility service');
  tab.click();
  delay(1);
  const selected = ['AXValue', 'AXSelected'].some(name => {
    const attribute = tab.attributes.byName(name);
    if (!attribute.exists()) return false;
    const value = attribute.value();
    return value === true || value === 1;
  });
  if (!selected) throw new Error('Could not confirm Web Inspector Network tab selection');
  const windows = ObjC.deepUnwrap($.CGWindowListCopyWindowInfo($.kCGWindowListOptionOnScreenOnly, $.kCGNullWindowID));
  const window = windows.find(info => info.kCGWindowOwnerName === 'Safari' && info.kCGWindowLayer === 0
    && info.kCGWindowName === front.name());
  if (!window) throw new Error('No matching visible Safari window for screenshot');
  return String(window.kCGWindowNumber);
}

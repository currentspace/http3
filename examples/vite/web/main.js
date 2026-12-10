import { greeting } from './message.js';

document.querySelector('#protocol').textContent =
  performance.getEntriesByType('navigation')[0]?.nextHopProtocol || 'unavailable';
const message = document.querySelector('#message');
message.textContent = greeting;

if (import.meta.hot) {
  import.meta.hot.accept('./message.js', updated => {
    if (updated) message.textContent = updated.greeting;
  });
}

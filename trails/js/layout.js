// Swapping the big and small views, scroll buttons, and the frame around the big view.
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var stage = $('stage'), slot = $('slot'), swap = $('swap'), frame = $('frame'), hero = frame.parentNode;

  function name() {
    var big = stage.querySelector('canvas').id;
    $('miniName').textContent = big === 'cGroup' ? 'All alone' : $('groupTag').textContent;
  }
  function place() {
    var c = stage.querySelector('canvas').getBoundingClientRect(), o = hero.getBoundingClientRect();
    frame.style.left = (c.left - o.left - 14) + 'px'; frame.style.top = (c.top - o.top - 14) + 'px';
    frame.style.width = (c.width + 28) + 'px'; frame.style.height = (c.height + 28) + 'px';
  }

  swap.onclick = function () {
    var big = stage.querySelector('canvas'), small = slot.querySelector('canvas');
    stage.appendChild(small);
    slot.insertBefore(big, swap);
    name();
    window.dispatchEvent(new Event('resize'));
    place();
  };
  $('n').addEventListener('input', name);
  $('help').onclick = function () { $('drawer').scrollIntoView({ behavior: 'smooth' }); };
  $('close').onclick = function () { window.scrollTo({ top: 0, behavior: 'smooth' }); };
  addEventListener('resize', place);
  place();
})();

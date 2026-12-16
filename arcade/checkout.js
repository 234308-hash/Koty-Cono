(() => {
  const pattern = /^KQ-[A-F0-9]{24}$/;
  const url = new URL(location.href);
  const offered = (url.searchParams.get('scoop_coupon') ?? '').toUpperCase();
  if (url.searchParams.has('scoop_coupon')) {
    url.searchParams.delete('scoop_coupon');
    history.replaceState(history.state,'',url.pathname+url.search+url.hash);
  }
  async function call(action,code,items,city,orderId) {
    const response = await fetch('/api/scoop-quest?action='+action,{
      method:'POST',headers:{ 'Content-Type':'application/json' },
      body:JSON.stringify({ code,items:items.map(({ id,size,topping,qty })=>({ id,size,topping,qty })),city,orderId }),
      signal:AbortSignal.timeout(9500)
    });
    const answer = await response.json();
    if (!response.ok || !answer.sandbox) throw new Error(answer.error??'The arcade coupon is currently unavailable.');
    return answer;
  }
  window.KotyArcadeCheckout = {
    matches:code=>pattern.test(code),
    offered:pattern.test(offered)?offered:null,
    quote:(code,items,city)=>call('quote',code,items,city),
    redeem:(code,items,city,orderId)=>call('redeem',code,items,city,orderId)
  };
})();

export default [{
  files:['arcade/**/*.{js,mjs}','scoop-server/**/*.mjs','api/**/*.js'],
  rules:{
    'no-dupe-args':'error','no-dupe-keys':'error','no-duplicate-case':'error','no-unreachable':'error',
    'no-constant-condition':['error',{checkLoops:false}],'no-fallthrough':'error',
    'no-unused-vars':['error',{args:'after-used',vars:'all',caughtErrors:'none'}],
    'no-unsafe-finally':'error','valid-typeof':'error'
  }
}];

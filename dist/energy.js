/* Decorative emerald caustics. Never represents prices or account sales. */
(()=>{
 const canvas=document.querySelector('#energy-canvas');if(!canvas)return;
 const gl=canvas.getContext('webgl',{alpha:true,antialias:false,powerPreference:'low-power'});if(!gl)return;
 const vertex='attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
 const fragment=`precision mediump float;
 uniform vec2 resolution;uniform float time;
 void main(){
  vec2 uv=gl_FragCoord.xy/resolution;vec2 p=(uv-.5)*vec2(resolution.x/resolution.y,1.);
  float t=time*.13;float light=0.;float halo=0.;
  for(int i=0;i<7;i++){
   float f=float(i);float x=p.x+.14*f;
   float curve=.21*sin(x*2.4+t+f*.23)+.13*sin(x*4.1-t*.7+f*.42);
   float d=abs(p.y-curve+(f-3.)*.032);
   float bend=.65+.35*sin(x*2.-t+f);
   light+=.0016*bend/(d+.004);halo+=.009/(d+.08);
  }
  float mask=smoothstep(-.95,.45,p.x);
  vec3 color=vec3(.78,.39,1.)*light*.88+vec3(.14,.035,.25)*halo;
  color*=mask;float fade=smoothstep(0.,.2,uv.x)*smoothstep(1.,.75,uv.y);
  gl_FragColor=vec4(color*fade,.9);
 }`;
 function shader(type,source){const s=gl.createShader(type);gl.shaderSource(s,source);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))return null;return s;}
 const v=shader(gl.VERTEX_SHADER,vertex),f=shader(gl.FRAGMENT_SHADER,fragment);if(!v||!f)return;
 const program=gl.createProgram();gl.attachShader(program,v);gl.attachShader(program,f);gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))return;gl.useProgram(program);
 const buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,-1,1,1,-1,1,1]),gl.STATIC_DRAW);
 const position=gl.getAttribLocation(program,'p');gl.enableVertexAttribArray(position);gl.vertexAttribPointer(position,2,gl.FLOAT,false,0,0);
 const size=gl.getUniformLocation(program,'resolution'),clock=gl.getUniformLocation(program,'time');const reduced=matchMedia('(prefers-reduced-motion: reduce)');let visible=true,frame=0,last=0;
 function draw(t){frame=0;if(!visible||document.hidden)return;if(t-last>32||reduced.matches){last=t;const ratio=Math.min(devicePixelRatio,1.25);const w=Math.max(1,Math.round(canvas.clientWidth*ratio)),h=Math.max(1,Math.round(canvas.clientHeight*ratio));if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;gl.viewport(0,0,w,h)}gl.uniform2f(size,w,h);gl.uniform1f(clock,reduced.matches?3:t/1000);gl.drawArrays(gl.TRIANGLES,0,6)}if(!reduced.matches)frame=requestAnimationFrame(draw);}
 function resume(){if(frame)cancelAnimationFrame(frame);frame=0;if(visible&&!document.hidden)frame=requestAnimationFrame(draw);}
 new IntersectionObserver(entries=>{visible=entries[0].isIntersecting;resume()}).observe(canvas);document.addEventListener('visibilitychange',resume);reduced.addEventListener('change',resume);window.addEventListener('resize',resume);
})();

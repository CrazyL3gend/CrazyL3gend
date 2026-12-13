function render(rows,mode){
  const dark=mode==='dark'
  const fg=dark?'#f0f6fc':'#1f2328',muted=dark?'#a2adba':'#59636e',green=dark?'#56d364':'#1a7f37'
  const esc=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
  const text=(x,y,s,size=15,color=fg,w=400,anchor='start')=>'<text x="'+x+'" y="'+y+'" font-size="'+size+'" fill="'+color+'" font-weight="'+w+'" text-anchor="'+anchor+'">'+esc(s)+'</text>'
  const box=(x,y,w,h,fill,r=0)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="'+r+'" fill="'+fill+'"/>'
  let body=text(12,29,'Most Used Languages',20,green,600)
  body+='<clipPath id="bar">'+box(12,47,418,10,'white',5)+'</clipPath><g clip-path="url(#bar)">'
  let offset=0
  const sum=rows.reduce((s,r)=>s+Number(r.pct),0)
  for(const row of rows){
    const w=418*Number(row.pct)/sum
    body+=box((12+offset).toFixed(2),47,w.toFixed(2),10,row.color)
    offset+=w
  }
  body+='</g>'
  rows.forEach(({name,pct,color},i)=>{
    const x=12+216*(i%2),y=88+27*Math.floor(i/2)
    body+=box(x,y-10,10,10,color,5)+text(x+18,y,name,Math.min(15,Math.floor(166/name.length)))+text(x+198,y,pct+'%',15,muted,400,'end')
  })
  return '<svg xmlns="http://www.w3.org/2000/svg" width="444" height="190" viewBox="0 0 444 190" role="img"><title>Most Used Languages</title><g font-family="Segoe UI,Arial,sans-serif">'+body+'</g></svg>\n'
}
module.exports = render

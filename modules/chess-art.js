// Original two-tone Staunton silhouettes, 48-unit grid.
const foot='<path d="M12 35h24q2 0 2.8 2.2l2 5H7.2l2-5Q10 35 12 35Z"/><path class="cut" d="M11 38.5h26"/>';
const shapes={
 p:'<path d="M11 39q.4-6.1 7-9c2-1.6 2.6-4.1 2.5-6.3a7.6 7.6 0 1 1 7 0c-.1 2.2.5 4.7 2.5 6.3 6.6 2.9 7 9 7 9l1 3H10Z"/><path class="cut" d="M13 38.5h22"/>',
 r:'<path d="M10 7h6v5h5V7h6v5h5V7h6v11l-5 4 1 10 3 4H11l3-4 1-10-5-4Z"/><path class="cut" d="M11 17h26M16 21h16M15 32h18"/>'+foot,
 n:'<path d="M12 36c1-5 5-7 9-10 3.2-2.2 4.7-5 4.6-8.3-2.6 2.8-4.6 2.3-7.5 3.6l-4.5 5.2c-1.3 1.5-3.1 1.6-4.6.1l-2.5-2.4 4.6-9.4 4.1-5.3L15 4l5 3 5-3-.4 3.8C37 10 40 22 37 36Z"/><path class="cut" d="M26 11.6q10 5 7.5 21.3M9 23l1-1.5"/><circle cx="17.5" cy="14" r="1.5" class="spot"/>'+foot,
 b:'<path d="M13 35c4-3 5-6 5-9Q6 17 24 7q18 10 6 19c0 3 1 6 5 9Z"/><circle cx="24" cy="6" r="3"/><path class="cut" d="m29 12-8 9M18 25h12m-12 4h12"/>'+foot,
 q:'<path d="m7 15 9 8-1-13 6 10 3-14 3 14 6-10-1 13 9-8-6 15 1 6H12l1-6Z"/>'+[[7,15],[15,10],[24,6],[33,10],[41,15]].map(([x,y])=>'<circle cx="'+x+'" cy="'+y+'" r="2.6"/>').join('')+'<path class="cut" d="M14 28q10-2.7 20 0m-20 4q10-2.7 20 0"/>'+foot,
 k:'<path d="M24 3v10m-5-6h10" stroke-width="3"/><path d="M24 29C15 16 19 12 24 12s9 4 0 17Z"/><path d="M13 36c3-8-5-8-5-15 0-8 11-8.4 16 3 5-11.4 16-11 16-3 0 7-8 7-5 15Z"/><path class="cut" d="M13 29q11-4 22 0m-21 4q10-3.6 20 0m-10-9v3"/>'+foot,
};
export function piece(t,c){
 return '<svg aria-hidden="true" class="nch-man nch-'+c+'" viewBox="0 0 48 48" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round">'+shapes[t]+'</svg>';
}
const icons={
 close:'M5 5l14 14M19 5 5 19',back:'M15 5l-7 7 7 7',next:'M9 5l7 7-7 7',down:'M5 9l7 7 7-7',end:'m5 5 7 7-7 7M18 5v14',undo:'M8 5l-5 5 5 5M3 10h11a5 5 0 0 1 0 10h-3',
 history:'M3 11a9 9 0 1 1 2 7M3 5v6h6M12 7v5l4 2',
 flip:'M3 8h17l-5-5M21 16H4l5 5',
 hint:'M9 17c0-4-4-4-4-9a7 7 0 1 1 14 0c0 5-4 5-4 9ZM10 21h4',
 flag:'M5 21V4q4-3 8 0t7 0v10q-3 3-7 0t-8 0',
 more:'M5 12h.2M12 12h.2M19 12h.2',
};
export const icon=k=>'<svg class="nch-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="'+(k==='more'?4:1.75)+'" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="'+icons[k]+'"/></svg>';

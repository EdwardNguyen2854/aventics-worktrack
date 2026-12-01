import {useEffect, useRef, useState} from 'react';
import {ChevronLeft, ChevronRight, PanelLeft} from 'lucide-react';

type Command='close'|'undo'|'redo'|'cut'|'copy'|'paste'|'selectAll'|'zoomIn'|'zoomOut'|'resetZoom'|'fullscreen'|'about';
declare global {
  interface Window {
    worktrackDesktop?: {isDesktop: boolean; command: (command: Command) => void};
  }
}
interface Props {
  pages?: Array<{id:string; label:string}>;
  page?: string;
  onNavigate?: (page:string)=>void;
  onBack?: ()=>void;
  onForward?: ()=>void;
  canBack?: boolean;
  canForward?: boolean;
  collapsed?: boolean;
  onToggleSidebar?: ()=>void;
}

export function WindowMenu(props:Props) {
  const [open,setOpen]=useState<string|null>(null);
  const root=useRef<HTMLDivElement>(null);
  const buttons=useRef<Record<string,HTMLButtonElement|null>>({});
  const editingTarget=useRef<HTMLElement|null>(null);
  const editingRange=useRef<Range|null>(null);
  useEffect(()=>{
    const remember=(event:FocusEvent)=>{
      if(event.target instanceof HTMLElement&&!root.current?.contains(event.target)){
        editingTarget.current=event.target;
        editingRange.current=null;
      }
    };
    const preserve=(event:FocusEvent)=>{
      if(event.target===editingTarget.current&&editingTarget.current?.isContentEditable){
        const selection=window.getSelection();
        editingRange.current=selection?.rangeCount?selection.getRangeAt(0).cloneRange():null;
      }
    };
    document.addEventListener('focusin',remember);
    document.addEventListener('focusout',preserve);
    return()=>{document.removeEventListener('focusin',remember);document.removeEventListener('focusout',preserve);};
  },[]);
  useEffect(()=>{
    if(!open)return;
    const dismiss=(event:PointerEvent)=>{if(!root.current?.contains(event.target as Node))setOpen(null);};
    const keyboard=(event:KeyboardEvent)=>{
      if(event.key==='Escape'){setOpen(null);buttons.current[open]?.focus();}
    };
    document.addEventListener('pointerdown',dismiss);
    document.addEventListener('keydown',keyboard);
    return()=>{document.removeEventListener('pointerdown',dismiss);document.removeEventListener('keydown',keyboard);};
  },[open]);
  if(!window.worktrackDesktop?.isDesktop)return null;
  const command=(value:Command)=>{
    if(['undo','redo','cut','copy','paste','selectAll'].includes(value)){
      const target=editingTarget.current;
      if(target?.isConnected){
        const input=target instanceof HTMLInputElement||target instanceof HTMLTextAreaElement?target:null;
        const start=input?.selectionStart,end=input?.selectionEnd,direction=input?.selectionDirection;
        const savedRange=editingRange.current;
        target.focus({preventScroll:true});
        if(input&&start!=null&&end!=null)input.setSelectionRange(start,end,direction||undefined);
        else if(target.isContentEditable&&savedRange){
          const selection=window.getSelection();
          selection?.removeAllRanges();
          selection?.addRange(savedRange);
        }
      }
    }
    window.worktrackDesktop?.command(value);
  };
  const menus:Array<{name:string; items:Array<{label:string; action:()=>void; checked?:boolean}>}>=[
    {name:'File',items:[{label:'Exit',action:()=>command('close')}]},
    {name:'Edit',items:([
      ['Undo text edit','undo'],['Redo text edit','redo'],['Cut','cut'],['Copy','copy'],['Paste','paste'],['Select all','selectAll']
    ] as Array<[string,Command]>).map(([label,value])=>({label,action:()=>command(value)}))},
    {name:'View',items:[
      ...(props.pages||[]).map(entry=>({label:entry.label,checked:entry.id===props.page,action:()=>props.onNavigate?.(entry.id)})),
      {label:'Zoom in',action:()=>command('zoomIn')},{label:'Zoom out',action:()=>command('zoomOut')},
      {label:'Actual size',action:()=>command('resetZoom')},{label:'Full screen',action:()=>command('fullscreen')}
    ]},
    {name:'Help',items:[{label:'About WorkTrack',action:()=>command('about')}]}
  ];
  return <div ref={root} className="av-window-menu" role="menubar" aria-label="Application menu">
    <button className="av-menu-nav" aria-label={props.collapsed?'Expand sidebar':'Collapse sidebar'} title="Toggle sidebar" disabled={!props.onToggleSidebar} onClick={props.onToggleSidebar}><PanelLeft size={16}/></button>
    <button className="av-menu-nav" aria-label="Back" title="Back" disabled={!props.canBack} onClick={props.onBack}><ChevronLeft size={14}/></button>
    <button className="av-menu-nav" aria-label="Forward" title="Forward" disabled={!props.canForward} onClick={props.onForward}><ChevronRight size={14}/></button>
    {menus.map(menu=><div className="av-menu-item" key={menu.name} onPointerEnter={()=>{if(open)setOpen(menu.name);}}>
      <button ref={node=>{buttons.current[menu.name]=node;}} className="av-menu-button" role="menuitem" aria-haspopup="menu" aria-expanded={open===menu.name}
        onMouseDown={event=>event.preventDefault()}
        onKeyDown={event=>{
          if(event.key==='ArrowDown'){event.preventDefault();setOpen(menu.name);requestAnimationFrame(()=>root.current?.querySelector<HTMLButtonElement>('[role="menu"] button')?.focus());}
        }} onClick={()=>setOpen(open===menu.name?null:menu.name)}>{menu.name}</button>
      {open===menu.name&&<div className="av-menu-dropdown" role="menu" aria-label={menu.name} onKeyDown={event=>{
        if(!['ArrowDown','ArrowUp','Home','End'].includes(event.key))return;
        event.preventDefault();
        const items=Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('button'));
        const index=items.indexOf(document.activeElement as HTMLButtonElement);
        const next=event.key==='Home'?0:event.key==='End'?items.length-1:(index+(event.key==='ArrowDown'?1:-1)+items.length)%items.length;
        items[next]?.focus();
      }}>{menu.items.map(item=><button key={item.label} role={item.checked!==undefined?'menuitemradio':'menuitem'} aria-checked={item.checked} onMouseDown={event=>event.preventDefault()} onClick={()=>{setOpen(null);buttons.current[menu.name]?.focus();item.action();}}><span>{item.label}</span>{item.checked&&<span aria-hidden="true">✓</span>}</button>)}</div>}
    </div>)}
  </div>;
}

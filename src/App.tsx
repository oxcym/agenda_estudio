import { useEffect, useState, useRef } from 'react';
import { supabase } from './supabase';
import { Sun, Sunset, Moon, Plus, Trash2, GripVertical, X, Camera, Image as ImageIcon, ArrowLeft, CheckCircle, Mic, Video, Send, Settings, Calendar, PieChart, Hourglass, Edit3, Clock } from 'lucide-react'; 

import { DndContext, closestCenter, KeyboardSensor, PointerSensor, useSensor, useSensors, useDroppable } from '@dnd-kit/core';
import { arrayMove, SortableContext, sortableKeyboardCoordinates, horizontalListSortingStrategy, rectSortingStrategy, useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';

// --- INTERFACES ---
interface Materia { id: string; nombre: string; foto_perfil_ref: string; foto_encabezado_ref: string; color: string; cuatrimestre_id?: string | null; }
interface MedioGaleria { id: string; archivo: string; formato: 'foto' | 'video'; orientacion: string; posicion: number; cuatrimestre_id?: string | null; }
interface Cuatrimestre { id: string; nombre: string; created_at?: string; fecha_inicio?: string | null; fecha_fin?: string | null; }
interface Pendiente { 
  id: string; materia_id: string; nombre: string; fecha: string; foto_encabezado_ref: string; 
  calificacion_obtenida: number | null; calificacion_maxima: number; 
  nota_final: string | null; multimedio_final_ref: string | null; 
}
interface Sesion {
  id: string; materia_id: string; nombre: string; nota: string | null; hora_inicio: string; hora_fin: string; foto_ref: string | null; created_at: string; fecha: string;
  estado?: 'completada' | 'faltante' | null; nota_registro?: string | null; multimedio_registro_ref?: string | null; fecha_registro?: string | null;
}
interface Proceso { id: string; pendiente_id: string; nota_texto: string; multimedio_ref: string; audio_ref: string; fecha_registro: string; }

const COLORES_PUNTO = ['#4ade80', '#f87171', '#60a5fa', '#facc15', '#c084fc', '#fb923c', '#f43f5e', '#2dd4bf'];

// =====================================================================
// COMPONENTES REUTILIZABLES
// =====================================================================

const ImagenConfigurada = ({ url, style, tipo, tamañoContenedor, ...props }: any) => {
  if (!url) return null;

  const partes = url.split('?');
  const base = partes[0];
  let x = 0, y = 0, z = 1;
  if (partes[1]) {
    const params = new URLSearchParams(partes[1]);
    x = parseFloat(params.get('x') || '0');
    y = parseFloat(params.get('y') || '0');
    z = parseFloat(params.get('z') || '1');
  }

  let transformValue = `translate(${x}px, ${y}px) scale(${z})`;

  if (tipo === 'perfil' && tamañoContenedor) {
    const proporcion = tamañoContenedor / 120;
    transformValue = `translate(${x * proporcion}px, ${y * proporcion}px) scale(${z})`;
  } else if (tipo === 'fondoBanner') {
    transformValue = `translate(${x * 7.85}px, ${y * 7.85}px) scale(${z})`;
  } else if (tipo === 'fondoMateria') {
    transformValue = `translate(${x * 2}px, ${y * 2}px) scale(${z})`;
  }

  return (
    <div style={{ ...style, overflow: 'hidden', display: 'flex', justifyContent: 'center', alignItems: 'center', position: 'relative' }}>
      <img 
        src={base} 
        draggable={false}
        {...props}
        style={{
          maxWidth: '100%',
          maxHeight: '100%',
          objectFit: 'contain', 
          transform: transformValue, 
          transformOrigin: 'center',
          userSelect: 'none',
          pointerEvents: 'none'
        }} 
      />
    </div>
  );
};

const ImagenPortadaTarjeta = ({ url }: { url: string }) => {
  if (!url) return null;
  const partes = url.split('?');
  const base = partes[0];
  let x = 0, y = 0, z = 1;
  if (partes[1]) {
    const params = new URLSearchParams(partes[1]);
    x = parseFloat(params.get('x') || '0');
    y = parseFloat(params.get('y') || '0');
    z = parseFloat(params.get('z') || '1');
  }

  return (
    <div style={{ position: 'absolute', inset: 0, overflow: 'hidden', display: 'flex', justifyContent: 'center', alignItems: 'center', backgroundColor: '#000' }}>
      <img
        src={base}
        draggable={false}
        style={{
          position: 'absolute',
          maxWidth: '100%',
          maxHeight: '100%',
          objectFit: 'contain',
          transform: `translate(${x}px, ${y}px) scale(${z})`,
          transformOrigin: 'center',
          userSelect: 'none',
          pointerEvents: 'none'
        }}
      />
    </div>
  );
};

const detectarOrientacionArchivo = (file: File): Promise<'horizontal' | 'vertical'> => {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const limpiar = () => URL.revokeObjectURL(url);

    if (file.type.startsWith('video')) {
      const video = document.createElement('video');
      video.preload = 'metadata';
      video.onloadedmetadata = () => {
        const orientacion = video.videoWidth >= video.videoHeight ? 'horizontal' : 'vertical';
        limpiar();
        resolve(orientacion);
      };
      video.onerror = () => {
        limpiar();
        resolve('vertical');
      };
      video.src = url;
      return;
    }

    const img = new Image();
    img.onload = () => {
      const orientacion = img.naturalWidth >= img.naturalHeight ? 'horizontal' : 'vertical';
      limpiar();
      resolve(orientacion);
    };
    img.onerror = () => {
      limpiar();
      resolve('vertical');
    };
    img.src = url;
  });
};

const ModalCalendarioSesiones = ({ abierto, alCerrar, sesiones, materias, actual, titulo, onSeleccionarSesion }: any) => {
  const [mesVisible, setMesVisible] = useState(() => {
    const hoy = new Date();
    return new Date(hoy.getFullYear(), hoy.getMonth(), 1);
  });

  if (!abierto) return null;

  const nombresMes = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
  const diasSemana = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
  const año = mesVisible.getFullYear();
  const mes = mesVisible.getMonth();
  const primerDia = new Date(año, mes, 1);
  const totalDias = new Date(año, mes + 1, 0).getDate();
  const espaciosInicio = primerDia.getDay() === 0 ? 6 : primerDia.getDay() - 1;
  const sesionesDelMes = [...sesiones]
    .filter((s: Sesion) => {
      if (!s.fecha) return false;
      const [yyyy, mm] = s.fecha.split('-');
      return Number(yyyy) === año && Number(mm) === mes + 1;
    })
    .sort((a: Sesion, b: Sesion) => `${a.fecha} ${a.hora_inicio || ''}`.localeCompare(`${b.fecha} ${b.hora_inicio || ''}`));

  const formatearHoraCalendario = (hora: string) => hora ? hora.slice(0, 5) : '';
  const obtenerMateria = (materiaId: string) => materias?.find((m: Materia) => m.id === materiaId);
  const cambiarMes = (direccion: number) => setMesVisible(new Date(año, mes + direccion, 1));
  const celdas = Array.from({ length: espaciosInicio + totalDias }, (_, index) => index < espaciosInicio ? null : index - espaciosInicio + 1);

  return (
    <div onClick={alCerrar} style={{ position: 'fixed', inset: 0, zIndex: 20000, backgroundColor: 'rgba(0,0,0,0.58)', backdropFilter: 'blur(12px)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '30px', animation: 'calendarFade 0.25s ease-out' }}>
      <div onClick={e => e.stopPropagation()} style={{ width: 'min(1180px, 96vw)', maxHeight: '90vh', overflow: 'hidden', borderRadius: '34px', backgroundColor: actual.cardBg, color: actual.text, border: `1px solid ${actual.borderColor}`, boxShadow: '0 30px 90px rgba(0,0,0,0.55), 0 0 0 1px rgba(255,255,255,0.04) inset', animation: 'calendarPop 0.32s cubic-bezier(0.22, 1, 0.36, 1)' }}>
        <div style={{ padding: '28px 32px 20px 32px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '20px', borderBottom: `1px solid ${actual.borderColor}` }}>
          <div>
            <h2 style={{ margin: 0, fontFamily: 'serif', fontSize: '34px', letterSpacing: '-0.5px' }}>{titulo}</h2>
            <p style={{ margin: '6px 0 0 0', opacity: 0.55, fontSize: '14px', fontWeight: '600' }}>{sesionesDelMes.length} sesiones en {nombresMes[mes]} {año}</p>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <button onClick={() => cambiarMes(-1)} style={{ width: '42px', height: '42px', borderRadius: '50%', border: `1px solid ${actual.borderColor}`, backgroundColor: actual.bg, color: actual.text, cursor: 'pointer', fontSize: '22px', boxShadow: '0 8px 24px rgba(0,0,0,0.12)' }}>‹</button>
            <div style={{ minWidth: '190px', textAlign: 'center', fontWeight: '900', letterSpacing: '0.4px' }}>{nombresMes[mes]} {año}</div>
            <button onClick={() => cambiarMes(1)} style={{ width: '42px', height: '42px', borderRadius: '50%', border: `1px solid ${actual.borderColor}`, backgroundColor: actual.bg, color: actual.text, cursor: 'pointer', fontSize: '22px', boxShadow: '0 8px 24px rgba(0,0,0,0.12)' }}>›</button>
            <button onClick={alCerrar} style={{ width: '42px', height: '42px', borderRadius: '50%', border: 'none', backgroundColor: actual.text, color: actual.bg, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', marginLeft: '8px' }}><X size={20}/></button>
          </div>
        </div>

        <div style={{ padding: '24px 32px 32px 32px', overflowY: 'auto', maxHeight: 'calc(90vh - 120px)' }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '10px', marginBottom: '10px' }}>
            {diasSemana.map(dia => <div key={dia} style={{ textAlign: 'center', fontSize: '12px', fontWeight: '900', opacity: 0.45, letterSpacing: '1px' }}>{dia}</div>)}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '10px' }}>
            {celdas.map((dia, index) => {
              const fechaCelda = dia ? `${año}-${String(mes + 1).padStart(2, '0')}-${String(dia).padStart(2, '0')}` : '';
              const sesionesDia = dia ? sesionesDelMes.filter((s: Sesion) => s.fecha === fechaCelda) : [];

              return (
                <div key={index} style={{ minHeight: '132px', borderRadius: '22px', backgroundColor: dia ? actual.bg : 'transparent', border: dia ? `1px solid ${actual.borderColor}` : '1px solid transparent', padding: '12px', boxShadow: dia && sesionesDia.length > 0 ? '0 12px 30px rgba(0,0,0,0.12)' : 'none', overflow: 'hidden' }}>
                  {dia && (
                    <>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                        <span style={{ fontSize: '15px', fontWeight: '900', opacity: sesionesDia.length > 0 ? 1 : 0.45 }}>{dia}</span>
                        {sesionesDia.length > 0 && <span style={{ fontSize: '10px', fontWeight: '900', opacity: 0.55 }}>{sesionesDia.length}</span>}
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '7px', maxHeight: '90px', overflowY: 'auto', paddingRight: '2px' }}>
                        {sesionesDia.map((sesion: Sesion) => {
                          const materiaSesion = obtenerMateria(sesion.materia_id);
                          const colorSesion = materiaSesion?.color || '#60a5fa';
                          const estadoColor = sesion.estado === 'completada' ? '#22c55e' : sesion.estado === 'faltante' ? '#ef4444' : colorSesion;
                          const nombreMateria = materiaSesion?.nombre || 'Materia';

                          return (
                            <div
                              key={sesion.id}
                              onClick={(e) => { e.stopPropagation(); if (onSeleccionarSesion) onSeleccionarSesion(sesion); }}
                              style={{ borderRadius: '14px', padding: '8px 9px', backgroundColor: `${colorSesion}22`, border: `1px solid ${estadoColor}66`, boxShadow: `0 0 18px ${colorSesion}18`, cursor: 'pointer' }}
                            >
                              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '3px' }}>
                                <span style={{ width: '7px', height: '7px', borderRadius: '50%', backgroundColor: estadoColor, flexShrink: 0 }} />
                                <strong style={{ fontSize: '12px', lineHeight: 1.2, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{sesion.nombre}</strong>
                              </div>
                              <div style={{ fontSize: '10px', opacity: 0.68, fontWeight: '700', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{formatearHoraCalendario(sesion.hora_inicio)} - {formatearHoraCalendario(sesion.hora_fin)} · {nombreMateria}</div>
                            </div>
                          );
                        })}
                      </div>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};

const TrashZone = ({ activeId, actual }: any) => {
  const { setNodeRef, isOver } = useDroppable({ id: 'trash-bin' });
  return (
    <div 
      ref={setNodeRef} 
      style={{ 
        display: 'flex', alignItems: 'center', gap: '8px',
        color: isOver ? '#fff' : '#ff4444', 
        backgroundColor: isOver ? '#ff4444' : actual.bg, 
        opacity: activeId ? 1 : 0, 
        scale: activeId ? (isOver ? '1.05' : '1') : '0.7', 
        transformOrigin: 'center', 
        transition: 'all 0.2s ease-out', 
        padding: '10px 20px', 
        borderRadius: '30px', 
        border: isOver ? '1px solid #ff4444' : '1px dashed #ff4444', 
        pointerEvents: activeId ? 'auto' : 'none',
        flexShrink: 0
      }}>
      <Trash2 size={20} style={{ animation: activeId && !isOver ? 'pulse 1s infinite' : 'none' }} />
      <span style={{ fontSize: '13px', letterSpacing: '1px', fontWeight: 'bold' }}>
        {isOver ? '¡SUELTA AQUÍ!' : 'SOLTAR PARA ELIMINAR'}
      </span>
    </div>
  );
};

const SortableMedioCard = ({ medio, actual, mostrarControles, setMostrarControles, isDragging, onDoubleClick }: any) => {
  const { attributes, listeners, setNodeRef, transform, transition } = useSortable({ id: medio.id });
  const estiloDnd = { transition, transform: CSS.Transform.toString(transform), opacity: isDragging ? 0.3 : 1, scale: isDragging ? 1.05 : 1, zIndex: isDragging ? 999 : 1, boxShadow: isDragging ? '0 18px 34px rgba(0,0,0,0.20)' : 'none' };
  
  return (
    <div 
      ref={setNodeRef} 
      style={{ ...estiloDnd, flex: '0 0 auto', width: medio.orientacion === 'horizontal' ? '500px' : '300px', height: '400px', position: 'relative', borderRadius: '16px', overflow: 'hidden', backgroundColor: actual.cardBg, transition: 'all 0.3s ease', cursor: isDragging ? 'grabbing' : 'pointer', border: '1px solid rgba(0,0,0,0.06)' }} 
      onMouseEnter={() => setMostrarControles(medio.id)} 
      onMouseLeave={() => setMostrarControles(null)} 
      onDoubleClick={() => onDoubleClick(medio)}>
        <div {...attributes} {...listeners} style={{ position: 'absolute', top: 10, right: 10, zIndex: 10, color: '#fff', opacity: mostrarControles === medio.id || isDragging ? 0.6 : 0, transition: 'opacity 0.2s', cursor: 'grab' }}><GripVertical size={20} /></div>
        <div style={{ width: '100%', height: '100%', backgroundColor: actual.cardBg }}>
            {medio.formato === 'foto' ? 
                <img src={medio.archivo} draggable={false} style={{ width: '100%', height: '100%', objectFit: 'cover', pointerEvents: 'none', filter: 'contrast(1.08) saturate(1.06) brightness(1.02)' }} /> 
                : 
                <video src={medio.archivo} controls={mostrarControles === medio.id} style={{ width: '100%', height: '100%', objectFit: 'cover', filter: 'contrast(1.08) saturate(1.06) brightness(1.02)' }} />
            }
        </div>
    </div>
  );
};

const SortablePendienteGlobal = ({ pendiente, materias, actual, isDragging, onSelect }: any) => {
  const { attributes, listeners, setNodeRef, transform, transition } = useSortable({ id: pendiente.id });
  const estiloDnd = { transition, transform: CSS.Transform.toString(transform), opacity: isDragging ? 0.5 : 1, scale: isDragging ? 1.02 : 1, zIndex: isDragging ? 999 : 1, boxShadow: isDragging ? '0 20px 40px rgba(0,0,0,0.3)' : actual.cardShadow, position: 'relative' as any };

  const materiaAsociada = materias.find((m: Materia) => m.id === pendiente.materia_id);
  const colorMateria = materiaAsociada?.color || '#60a5fa';
  const nombreMateria = materiaAsociada?.nombre || 'General';

  return (
    <div ref={setNodeRef} style={{ 
        ...estiloDnd, 
        height: '180px', 
        borderRadius: '20px', 
        backgroundColor: actual.cardBg, 
        overflow: 'hidden', 
        border: `1px solid ${actual.borderColor}`,
        display: 'flex',
        flexDirection: 'column'
    }}>
      <div onClick={() => onSelect && onSelect(pendiente)} style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', zIndex: 1, cursor: 'pointer' }}></div>

      {pendiente.foto_encabezado_ref && (
        <div style={{ position: 'absolute', inset: 0, backgroundColor: '#000', pointerEvents: 'none' }}>
           <ImagenConfigurada url={pendiente.foto_encabezado_ref} tipo="fondo" style={{ width: '100%', height: '100%' }} />
           <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(90deg, rgba(0,0,0,0.42) 0%, rgba(0,0,0,0.18) 50%, rgba(0,0,0,0.46) 100%)' }} />
           <div style={{ position: 'absolute', inset: 0, boxShadow: 'inset 0 0 44px rgba(0,0,0,0.30)' }} />
        </div>
      )}
      
      <div style={{ position: 'relative', zIndex: 2, padding: '25px', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', pointerEvents: 'none' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <div>
            <h3 style={{ margin: 0, fontSize: '20px', fontWeight: '600', letterSpacing: '-0.5px', textShadow: pendiente.foto_encabezado_ref ? '0 2px 10px rgba(0,0,0,0.8)' : 'none', color: pendiente.foto_encabezado_ref ? '#fff' : actual.text }}>
                {pendiente.nombre}
            </h3>
            <span style={{ fontSize: '12px', opacity: 0.8, letterSpacing: '0.5px', fontWeight: 'bold', color: pendiente.foto_encabezado_ref ? '#e2e8f0' : (nombreMateria !== 'General' ? colorMateria : actual.text), textShadow: pendiente.foto_encabezado_ref ? '0 1px 5px rgba(0,0,0,0.8)' : 'none' }}>
                {nombreMateria} • {pendiente.fecha.split('-').reverse().join('/')}
            </span>
          </div>
          <div style={{ width: '16px', height: '16px', borderRadius: '50%', backgroundColor: pendiente.calificacion_obtenida !== null ? 'transparent' : colorMateria, border: `3px solid ${pendiente.calificacion_obtenida !== null ? '#10b981' : colorMateria}`, boxShadow: `0 0 10px ${colorMateria}80`, flexShrink: 0 }}></div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
          <div {...attributes} {...listeners} style={{ cursor: 'grab', opacity: 0.5, color: pendiente.foto_encabezado_ref ? '#fff' : actual.text, display: 'flex', alignItems: 'center', pointerEvents: 'auto' }}>
            <GripVertical size={20} />
          </div>
          {pendiente.calificacion_obtenida !== null && (
            <div style={{ backgroundColor: 'rgba(16, 185, 129, 0.2)', color: pendiente.foto_encabezado_ref ? '#a7f3d0' : '#10b981', padding: '6px 12px', borderRadius: '10px', fontWeight: 'bold', fontSize: '12px', border: `1px solid ${pendiente.foto_encabezado_ref ? '#a7f3d0' : '#10b981'}` }}>
              Nota: {pendiente.calificacion_obtenida}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

const Lightbox = ({ medio, onCLose }: any) => {
  return (
    <div style={{ position: 'fixed', top: 0, left: 0, width: '100vw', height: '100vh', backgroundColor: 'rgba(0,0,0,0.9)', zIndex: 9999, display: 'flex', justifyContent: 'center', alignItems: 'center', animation: 'fadeIn 0.4s' }} onClick={(e) => e.target === e.currentTarget && onCLose()}>
        <button onClick={onCLose} style={{ position: 'absolute', top: 30, right: 30, background: 'none', border: 'none', color: '#fff', cursor: 'pointer', opacity: 0.7 }}><X size={30} /></button>
        <div style={{ position: 'relative', borderRadius: '20px', overflow: 'hidden', boxShadow: '0 30px 90px rgba(0,0,0,0.8)' }}>
            {medio.formato === 'foto' ? <img src={medio.archivo} draggable={false} style={{ display: 'block', maxHeight: '85vh', maxWidth: '85vw', objectFit: 'contain' }} /> : <video src={medio.archivo} controls style={{ display: 'block', maxHeight: '85vh', maxWidth: '85vw' }} />}
        </div>
    </div>
  );
};

const EditorImagenInteractiva = ({ preview, config, setConfig, shape, actual }: any) => {
  const contenedorRef = useRef<HTMLDivElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [startPos, setStartPos] = useState({ x: 0, y: 0 });

  useEffect(() => {
    const div = contenedorRef.current;
    if (!div) return;
    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      setConfig((prev: any) => {
         const factor = e.deltaY > 0 ? 0.85 : 1.15;
         let nuevoZoom = prev.z * factor;
         if (nuevoZoom < 0.01) nuevoZoom = 0.01;
         return { ...prev, z: nuevoZoom };
      });
    };
    div.addEventListener('wheel', handleWheel, { passive: false });
    return () => div.removeEventListener('wheel', handleWheel);
  }, [setConfig]);

  const handleMouseDown = (e: React.MouseEvent) => { setIsDragging(true); setStartPos({ x: e.clientX - config.x, y: e.clientY - config.y }); };
  const handleMouseMove = (e: React.MouseEvent) => { if (!isDragging) return; setConfig({ ...config, x: e.clientX - startPos.x, y: e.clientY - startPos.y }); };
  const handleMouseUp = () => setIsDragging(false);

  if (!preview) return null;
  const imagenLimpia = preview.split('?')[0];

  return (
    <div
      ref={contenedorRef} onMouseDown={handleMouseDown} onMouseMove={handleMouseMove} onMouseUp={handleMouseUp} onMouseLeave={handleMouseUp}
      style={{ 
        width: shape === 'perfil' ? '120px' : '100%', 
        height: shape === 'perfil' ? '120px' : 'auto', 
        aspectRatio: shape === 'perfil' ? '1 / 1' : '21 / 9',
        overflow: 'hidden', 
        cursor: isDragging ? 'grabbing' : 'grab', 
        position: 'relative', 
        borderRadius: shape === 'perfil' ? '18px' : '12px',
        border: `2px dashed ${actual.borderColor}`,
        userSelect: 'none',
        display: 'flex', 
        justifyContent: 'center',
        alignItems: 'center'
      }}
    >
      <img
        src={imagenLimpia}
        draggable={false}
        style={{
          maxWidth: '100%',
          maxHeight: '100%',
          objectFit: 'contain',
          transform: `translate(${config.x}px, ${config.y}px) scale(${config.z})`,
          transformOrigin: 'center', 
          pointerEvents: 'none', 
          userSelect: 'none'
        }}
      />
    </div>
  );
};

const ModalConfigurarMateria = ({ abierto, alCerrar, alGuardar, alEliminar, actual, materiaExistente }: any) => {
  const [nombre, setNombre] = useState(''); 
  const [colorPunto, setColorPunto] = useState(COLORES_PUNTO[0]); 
  
  const [perfil, setPerfil] = useState<File | null>(null); 
  const [previewPerfil, setPreviewPerfil] = useState('');
  const [configPerfil, setConfigPerfil] = useState({ x: 0, y: 0, z: 1 });

  const [encabezado, setEncabezado] = useState<File | null>(null); 
  const [previewFondo, setPreviewFondo] = useState('');
  const [configFondo, setConfigFondo] = useState({ x: 0, y: 0, z: 1 });

  const [subiendo, setSubiendo] = useState(false);
  const [confirmarEliminar, setConfirmarEliminar] = useState(false);

  const extraerConfig = (url: string) => {
    if (!url || !url.includes('?')) return { x: 0, y: 0, z: 1 };
    const params = new URLSearchParams(url.split('?')[1]);
    return { x: parseFloat(params.get('x') || '0'), y: parseFloat(params.get('y') || '0'), z: parseFloat(params.get('z') || '1') };
  };

  useEffect(() => {
    if (abierto) {
      setConfirmarEliminar(false);
      if (materiaExistente) {
        setNombre(materiaExistente.nombre); 
        setColorPunto(materiaExistente.color);
        setPreviewPerfil(materiaExistente.foto_perfil_ref); 
        setPreviewFondo(materiaExistente.foto_encabezado_ref);
        setConfigPerfil(extraerConfig(materiaExistente.foto_perfil_ref)); 
        setConfigFondo(extraerConfig(materiaExistente.foto_encabezado_ref));
        setPerfil(null); setEncabezado(null);
      } else {
        setNombre(''); setColorPunto(COLORES_PUNTO[0]); 
        setPerfil(null); setPreviewPerfil(''); setConfigPerfil({ x: 0, y: 0, z: 1 });
        setEncabezado(null); setPreviewFondo(''); setConfigFondo({ x: 0, y: 0, z: 1 });
      }
    }
  }, [abierto, materiaExistente]);

  useEffect(() => { if (perfil) { const url = URL.createObjectURL(perfil); setPreviewPerfil(url); setConfigPerfil({ x: 0, y: 0, z: 1 }); return () => URL.revokeObjectURL(url); } }, [perfil]);
  useEffect(() => { if (encabezado) { const url = URL.createObjectURL(encabezado); setPreviewFondo(url); setConfigFondo({ x: 0, y: 0, z: 1 }); return () => URL.revokeObjectURL(url); } }, [encabezado]);

  if (!abierto) return null;

  const handleSubmit = async (e: React.FormEvent) => { 
    e.preventDefault(); setSubiendo(true); 
    await alGuardar({ id: materiaExistente?.id, nombre, color: colorPunto, perfil, previewPerfilBase: previewPerfil, configPerfil, encabezado, previewFondoBase: previewFondo, configFondo }); 
    setSubiendo(false); alCerrar(); 
  };

  return (
    <div style={{ position: 'fixed', top: 0, left: 0, width: '100vw', height: '100vh', backgroundColor: 'rgba(0,0,0,0.7)', zIndex: 10000, display: 'flex', justifyContent: 'center', alignItems: 'center', backdropFilter: 'blur(5px)', animation: 'fadeIn 0.3s' }}>
      <div style={{ backgroundColor: actual.cardBg, padding: '40px', borderRadius: '24px', width: '550px', boxShadow: '0 20px 60px rgba(0,0,0,0.5)', position: 'relative', color: actual.text, border: `1px solid ${actual.borderColor}`, maxHeight: '90vh', overflowY: 'auto' }}>
        <button onClick={alCerrar} style={{ position: 'absolute', top: 20, right: 20, background: 'none', border: 'none', color: actual.text, cursor: 'pointer', opacity: 0.5 }}><X size={20}/></button>
        <h2 style={{ fontFamily: 'serif', marginTop: 0, marginBottom: '25px' }}>{materiaExistente ? 'Configurar Materia' : 'Nueva Materia'}</h2>
        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '25px' }}>
          <div>
            <label style={{ fontSize: '12px', opacity: 0.6, display: 'block', marginBottom: '8px' }}>NOMBRE</label>
            <input required value={nombre} onChange={e => setNombre(e.target.value)} style={{ width: '100%', padding: '12px', borderRadius: '10px', border: `1px solid ${actual.borderColor}`, backgroundColor: actual.bg, color: actual.text, outline: 'none', marginBottom: '15px', boxSizing: 'border-box' }} />
            <div style={{ display: 'flex', gap: '10px' }}>{COLORES_PUNTO.map(c => <button type="button" key={c} onClick={() => setColorPunto(c)} style={{ width: '24px', height: '24px', borderRadius: '50%', backgroundColor: c, border: colorPunto === c ? `3px solid ${actual.text}` : '2px solid transparent', cursor: 'pointer', transition: 'transform 0.2s', transform: colorPunto === c ? 'scale(1.2)' : 'scale(1)' }} />)}</div>
          </div>
          <div style={{ display: 'flex', gap: '20px' }}>
            <div style={{ flex: 1, backgroundColor: actual.bg, padding: '15px', borderRadius: '16px', border: `1px solid ${actual.borderColor}` }}>
               <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                 <label style={{ fontSize: '11px', opacity: 0.6 }}>PERFIL</label>
                 <label style={{ cursor: 'pointer', color: '#60a5fa', fontSize: '11px', fontWeight: 'bold' }}>Cambiar <input type="file" hidden accept="image/*" onChange={e => setPerfil(e.target.files?.[0] || null)} /></label>
               </div>
               <div style={{ display: 'flex', justifyContent: 'center' }}>
                 {previewPerfil ? <EditorImagenInteractiva preview={previewPerfil} config={configPerfil} setConfig={setConfigPerfil} shape="perfil" actual={actual} /> : <div style={{ width: '120px', height: '120px', borderRadius: '18px', border: `2px dashed ${actual.borderColor}`, display: 'flex', alignItems: 'center', justifyContent: 'center', opacity: 0.3 }}><Camera size={30}/></div>}
               </div>
            </div>
            <div style={{ flex: 1, backgroundColor: actual.bg, padding: '15px', borderRadius: '16px', border: `1px solid ${actual.borderColor}` }}>
               <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                 <label style={{ fontSize: '11px', opacity: 0.6 }}>FONDO</label>
                 <label style={{ cursor: 'pointer', color: '#60a5fa', fontSize: '11px', fontWeight: 'bold' }}>Cambiar <input type="file" hidden accept="image/*" onChange={e => setEncabezado(e.target.files?.[0] || null)} /></label>
               </div>
               <div>
                 {previewFondo ? <EditorImagenInteractiva preview={previewFondo} config={configFondo} setConfig={setConfigFondo} shape="fondo" actual={actual} /> : <div style={{ width: '100%', aspectRatio: '21/9', borderRadius: '12px', border: `2px dashed ${actual.borderColor}`, display: 'flex', alignItems: 'center', justifyContent: 'center', opacity: 0.3 }}><ImageIcon size={30}/></div>}
               </div>
            </div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '10px' }}>
            <button disabled={subiendo} type="submit" style={{ padding: '15px', borderRadius: '12px', border: 'none', backgroundColor: actual.text, color: actual.bg, fontWeight: 'bold', cursor: 'pointer', opacity: subiendo ? 0.5 : 1 }}>{subiendo ? 'GUARDANDO...' : 'GUARDAR CAMBIOS'}</button>
            {materiaExistente && (
              <div style={{ marginTop: '5px' }}>
                {confirmarEliminar ? (
                  <div style={{ backgroundColor: 'rgba(239, 68, 68, 0.05)', padding: '15px', borderRadius: '12px', border: '1px solid #ef4444', textAlign: 'center', animation: 'fadeIn 0.3s' }}>
                    <p style={{ color: '#ef4444', margin: '0 0 15px 0', fontSize: '14px', fontWeight: 'bold' }}>¿Seguro? Se borrarán sus pendientes también.</p>
                    <div style={{ display: 'flex', gap: '10px' }}>
                      <button type="button" onClick={() => setConfirmarEliminar(false)} style={{ flex: 1, padding: '10px', borderRadius: '8px', border: `1px solid ${actual.borderColor}`, backgroundColor: actual.bg, color: actual.text, cursor: 'pointer', fontWeight: 'bold' }}>Cancelar</button>
                      <button type="button" onClick={() => alEliminar(materiaExistente.id)} style={{ flex: 1, padding: '10px', borderRadius: '8px', border: 'none', backgroundColor: '#ef4444', color: '#fff', fontWeight: 'bold', cursor: 'pointer' }}>Sí, Eliminar</button>
                    </div>
                  </div>
                ) : (
                  <button type="button" onClick={() => setConfirmarEliminar(true)} style={{ width: '100%', padding: '15px', borderRadius: '12px', border: '1px solid #ef4444', color: '#ef4444', backgroundColor: 'transparent', fontWeight: 'bold', cursor: 'pointer', transition: 'all 0.2s' }}>ELIMINAR MATERIA</button>
                )}
              </div>
            )}
          </div>
        </form>
      </div>
    </div>
  );
};

const ModalGestorPendiente = ({ abierto, alCerrar, alGuardar, alEliminar, actual, pendienteExistente }: any) => {
  const [nombre, setNombre] = useState(''); 
  const [fecha, setFecha] = useState(''); 
  const [subiendo, setSubiendo] = useState(false);

  const [foto, setFoto] = useState<File | null>(null);
  const [previewFondo, setPreviewFondo] = useState('');
  const [configFondo, setConfigFondo] = useState({ x: 0, y: 0, z: 1 });
  const [confirmarEliminar, setConfirmarEliminar] = useState(false);

  const extraerConfig = (url: string) => {
    if (!url || !url.includes('?')) return { x: 0, y: 0, z: 1 };
    const params = new URLSearchParams(url.split('?')[1]);
    return { x: parseFloat(params.get('x') || '0'), y: parseFloat(params.get('y') || '0'), z: parseFloat(params.get('z') || '1') };
  };

  useEffect(() => {
    if (abierto) {
      setConfirmarEliminar(false);
      if (pendienteExistente) {
        setNombre(pendienteExistente.nombre);
        setFecha(pendienteExistente.fecha);
        setPreviewFondo(pendienteExistente.foto_encabezado_ref);
        setConfigFondo(extraerConfig(pendienteExistente.foto_encabezado_ref));
        setFoto(null);
      } else {
        setNombre(''); setFecha(''); setFoto(null); setPreviewFondo(''); setConfigFondo({ x: 0, y: 0, z: 1 });
      }
    }
  }, [abierto, pendienteExistente]);

  useEffect(() => { 
    if (foto) { 
      const url = URL.createObjectURL(foto); 
      setPreviewFondo(url); 
      setConfigFondo({ x: 0, y: 0, z: 1 }); 
      return () => URL.revokeObjectURL(url); 
    } 
  }, [foto]);

  if (!abierto) return null;

  const handleSubmit = async (e: React.FormEvent) => { 
    e.preventDefault(); 
    setSubiendo(true); 
    await alGuardar({ id: pendienteExistente?.id, nombre, fecha, foto, previewFondoBase: previewFondo, configFondo }); 
    setSubiendo(false); 
    alCerrar(); 
  };

  return (
    <div style={{ position: 'fixed', top: 0, left: 0, width: '100vw', height: '100vh', backgroundColor: 'rgba(0,0,0,0.7)', zIndex: 10000, display: 'flex', justifyContent: 'center', alignItems: 'center', backdropFilter: 'blur(5px)', animation: 'fadeIn 0.3s' }}>
      <div style={{ backgroundColor: actual.cardBg, padding: '40px', borderRadius: '24px', width: '500px', boxShadow: '0 20px 60px rgba(0,0,0,0.5)', position: 'relative', color: actual.text, border: `1px solid ${actual.borderColor}` }}>
        <button onClick={alCerrar} style={{ position: 'absolute', top: 20, right: 20, background: 'none', border: 'none', color: actual.text, cursor: 'pointer', opacity: 0.5 }}><X size={20}/></button>
        <h2 style={{ fontFamily: 'serif', marginTop: 0, marginBottom: '25px' }}>{pendienteExistente ? 'Configurar Pendiente' : 'Nuevo Pendiente'}</h2>
        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          
          <div>
            <label style={{ fontSize: '12px', opacity: 0.6, display: 'block', marginBottom: '8px' }}>NOMBRE DEL TEMA</label>
            <input required value={nombre} onChange={e => setNombre(e.target.value)} style={{ width: '100%', padding: '12px', borderRadius: '10px', border: `1px solid ${actual.borderColor}`, backgroundColor: actual.bg, color: actual.text, outline: 'none' }} />
          </div>
          
          <div>
            <label style={{ fontSize: '12px', opacity: 0.6, display: 'block', marginBottom: '8px' }}>FECHA A REALIZAR</label>
            <input required type="date" value={fecha} onChange={e => setFecha(e.target.value)} style={{ width: '100%', padding: '12px', borderRadius: '10px', border: `1px solid ${actual.borderColor}`, backgroundColor: actual.bg, color: actual.text, outline: 'none' }} />
          </div>

          <div style={{ backgroundColor: actual.bg, padding: '15px', borderRadius: '16px', border: `1px solid ${actual.borderColor}` }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
              <label style={{ fontSize: '11px', opacity: 0.6 }}>FOTO DE PORTADA</label>
              <label style={{ cursor: 'pointer', color: '#60a5fa', fontSize: '11px', fontWeight: 'bold' }}>
                 Cambiar <input type="file" hidden accept="image/*" onChange={e => setFoto(e.target.files?.[0] || null)} />
              </label>
            </div>
            <div>
              {previewFondo ? (
                <EditorImagenInteractiva preview={previewFondo} config={configFondo} setConfig={setConfigFondo} shape="fondo" actual={actual} />
              ) : (
                <div style={{ width: '100%', aspectRatio: '21/9', borderRadius: '12px', border: `2px dashed ${actual.borderColor}`, display: 'flex', alignItems: 'center', justifyContent: 'center', opacity: 0.3 }}>
                  <ImageIcon size={30}/>
                </div>
              )}
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '10px' }}>
            <button disabled={subiendo} type="submit" style={{ padding: '15px', borderRadius: '12px', border: 'none', backgroundColor: actual.text, color: actual.bg, fontWeight: 'bold', cursor: 'pointer', opacity: subiendo ? 0.5 : 1 }}>{subiendo ? 'GUARDANDO...' : 'GUARDAR CAMBIOS'}</button>
            
            {pendienteExistente && (
              <div style={{ marginTop: '5px' }}>
                {confirmarEliminar ? (
                  <div style={{ backgroundColor: 'rgba(239, 68, 68, 0.05)', padding: '15px', borderRadius: '12px', border: '1px solid #ef4444', textAlign: 'center', animation: 'fadeIn 0.3s' }}>
                    <p style={{ color: '#ef4444', margin: '0 0 15px 0', fontSize: '14px', fontWeight: 'bold' }}>¿Seguro? Se borrarán sus procesos.</p>
                    <div style={{ display: 'flex', gap: '10px' }}>
                      <button type="button" onClick={() => setConfirmarEliminar(false)} style={{ flex: 1, padding: '10px', borderRadius: '8px', border: `1px solid ${actual.borderColor}`, backgroundColor: actual.bg, color: actual.text, cursor: 'pointer', fontWeight: 'bold' }}>Cancelar</button>
                      <button type="button" onClick={() => alEliminar(pendienteExistente.id)} style={{ flex: 1, padding: '10px', borderRadius: '8px', border: 'none', backgroundColor: '#ef4444', color: '#fff', fontWeight: 'bold', cursor: 'pointer' }}>Sí, Eliminar</button>
                    </div>
                  </div>
                ) : (
                  <button type="button" onClick={() => setConfirmarEliminar(true)} style={{ width: '100%', padding: '15px', borderRadius: '12px', border: '1px solid #ef4444', color: '#ef4444', backgroundColor: 'transparent', fontWeight: 'bold', cursor: 'pointer', transition: 'all 0.2s' }}>ELIMINAR PENDIENTE</button>
                )}
              </div>
            )}
          </div>

        </form>
      </div>
    </div>
  );
};

const ModalGestorSesion = ({ abierto, alCerrar, alGuardar, actual }: any) => {
  const [nombre, setNombre] = useState('');
  const [nota, setNota] = useState('');
  const [horaInicio, setHoraInicio] = useState('');
  const [horaFin, setHoraFin] = useState('');
  const [fecha, setFecha] = useState('');
  const [foto, setFoto] = useState<File | null>(null);
  const [previewFondo, setPreviewFondo] = useState('');
  const [configFondo, setConfigFondo] = useState({ x: 0, y: 0, z: 1 });
  const [subiendo, setSubiendo] = useState(false);

  useEffect(() => {
    if (abierto) {
      setNombre('');
      setNota('');
      setHoraInicio('');
      setHoraFin('');
      setFecha('');
      setFoto(null);
      setPreviewFondo('');
      setConfigFondo({ x: 0, y: 0, z: 1 });
    }
  }, [abierto]);

  useEffect(() => {
    if (foto) {
      const url = URL.createObjectURL(foto);
      setPreviewFondo(url);
      setConfigFondo({ x: 0, y: 0, z: 1 });
      return () => URL.revokeObjectURL(url);
    }
  }, [foto]);

  if (!abierto) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubiendo(true);
    await alGuardar({ nombre, nota, horaInicio, horaFin, fecha, foto, previewFondoBase: previewFondo, configFondo });
    setSubiendo(false);
    alCerrar();
  };

  const inputBase = {
    width: '100%',
    padding: '18px',
    borderRadius: '16px',
    border: `1px solid ${actual.borderColor}`,
    backgroundColor: actual.bg,
    color: actual.text,
    outline: 'none',
    boxSizing: 'border-box' as any,
    fontSize: '18px'
  };

  return (
    <div style={{ position: 'fixed', top: 0, left: 0, width: '100vw', height: '100vh', backgroundColor: 'rgba(0,0,0,0.72)', zIndex: 10000, display: 'flex', justifyContent: 'center', alignItems: 'center', backdropFilter: 'blur(8px)', animation: 'fadeIn 0.3s', padding: '24px' }}>
      <div style={{ backgroundColor: actual.cardBg, padding: '52px 56px', borderRadius: '36px', width: '680px', maxWidth: '95vw', maxHeight: '92vh', overflowY: 'auto', boxShadow: '0 30px 90px rgba(0,0,0,0.65)', position: 'relative', color: actual.text, border: `1px solid ${actual.borderColor}` }}>
        <button onClick={alCerrar} style={{ position: 'absolute', top: 26, right: 26, background: 'none', border: 'none', color: actual.text, cursor: 'pointer', opacity: 0.55 }}><X size={30}/></button>
        <h2 style={{ fontFamily: 'serif', marginTop: 0, marginBottom: '42px', textAlign: 'center', fontSize: '38px', lineHeight: '1.1' }}>Nueva Sesión de Horario</h2>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '28px' }}>
          <div>
            <label style={{ fontSize: '16px', opacity: 0.6, display: 'block', marginBottom: '14px', textAlign: 'center', fontWeight: 'bold', letterSpacing: '0.5px' }}>NOMBRE DE LA SESIÓN</label>
            <input required value={nombre} onChange={e => setNombre(e.target.value)} placeholder="Ej. Clase de Cálculo" style={inputBase} />
          </div>

          <div>
            <label style={{ fontSize: '16px', opacity: 0.6, display: 'block', marginBottom: '14px', textAlign: 'center', fontWeight: 'bold', letterSpacing: '0.5px' }}>NOTA / SALÓN (Opcional)</label>
            <textarea value={nota} onChange={e => setNota(e.target.value)} placeholder="Ej. Edificio B, Aula 4" style={{ ...inputBase, minHeight: '82px', resize: 'none', fontFamily: 'inherit' }} />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '22px' }}>
            <div>
              <label style={{ fontSize: '16px', opacity: 0.6, display: 'block', marginBottom: '14px', textAlign: 'center', fontWeight: 'bold', letterSpacing: '0.5px' }}>HORA INICIO</label>
              <div style={{ position: 'relative' }}>
                <input required type="time" value={horaInicio} onChange={e => setHoraInicio(e.target.value)} style={{ ...inputBase, paddingRight: '50px' }} />
                <Clock size={24} style={{ position: 'absolute', right: '18px', top: '50%', transform: 'translateY(-50%)', opacity: 0.75, pointerEvents: 'none' }} />
              </div>
            </div>
            <div>
              <label style={{ fontSize: '16px', opacity: 0.6, display: 'block', marginBottom: '14px', textAlign: 'center', fontWeight: 'bold', letterSpacing: '0.5px' }}>HORA FIN</label>
              <div style={{ position: 'relative' }}>
                <input required type="time" value={horaFin} onChange={e => setHoraFin(e.target.value)} style={{ ...inputBase, paddingRight: '50px' }} />
                <Clock size={24} style={{ position: 'absolute', right: '18px', top: '50%', transform: 'translateY(-50%)', opacity: 0.75, pointerEvents: 'none' }} />
              </div>
            </div>
          </div>

          <div>
            <label style={{ fontSize: '16px', opacity: 0.6, display: 'block', marginBottom: '14px', textAlign: 'center', fontWeight: 'bold', letterSpacing: '0.5px' }}>FECHA</label>
            <input required type="date" value={fecha} onChange={e => setFecha(e.target.value)} style={inputBase} />
          </div>

          <div style={{ backgroundColor: actual.bg, padding: '20px', borderRadius: '20px', border: `1px solid ${actual.borderColor}` }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <label style={{ fontSize: '15px', opacity: 0.6, fontWeight: 'bold', letterSpacing: '0.4px' }}>IMAGEN DE REFERENCIA</label>
              <label style={{ cursor: 'pointer', color: '#60a5fa', fontSize: '15px', fontWeight: 'bold' }}>
                Cargar <input type="file" hidden accept="image/*" onChange={e => setFoto(e.target.files?.[0] || null)} />
              </label>
            </div>
            <div>
              {previewFondo ? (
                <EditorImagenInteractiva preview={previewFondo} config={configFondo} setConfig={setConfigFondo} shape="fondo" actual={actual} />
              ) : (
                <div style={{ width: '100%', aspectRatio: '21/9', borderRadius: '16px', border: `2px dashed ${actual.borderColor}`, display: 'flex', alignItems: 'center', justifyContent: 'center', opacity: 0.35 }}>
                  <ImageIcon size={48}/>
                </div>
              )}
            </div>
          </div>

          <button disabled={subiendo} type="submit" style={{ marginTop: '14px', padding: '20px', borderRadius: '18px', border: 'none', backgroundColor: actual.text, color: actual.bg, fontWeight: '900', cursor: 'pointer', opacity: subiendo ? 0.5 : 1, fontSize: '18px', letterSpacing: '0.5px' }}>{subiendo ? 'CREANDO...' : 'CREAR SESIÓN'}</button>
        </form>
      </div>
    </div>
  );
};

const ModalDetalleSesion = ({ sesion, materia, materias, actual, alCerrar, alActualizar, alEliminar }: any) => {
  const [modoConfig, setModoConfig] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [confirmarEliminar, setConfirmarEliminar] = useState(false);
  const [aviso, setAviso] = useState('');

  const [notaRegistro, setNotaRegistro] = useState('');
  const [mediaRegistro, setMediaRegistro] = useState<File | null>(null);
  const [previewRegistro, setPreviewRegistro] = useState('');

  const [nombre, setNombre] = useState('');
  const [nota, setNota] = useState('');
  const [fecha, setFecha] = useState('');
  const [horaInicio, setHoraInicio] = useState('');
  const [horaFin, setHoraFin] = useState('');
  const [foto, setFoto] = useState<File | null>(null);
  const [previewFondo, setPreviewFondo] = useState('');
  const [configFondo, setConfigFondo] = useState({ x: 0, y: 0, z: 1 });

  const materiaSesion = materia || materias?.find((m: Materia) => m.id === sesion?.materia_id);
  const colorSesion = materiaSesion?.color || '#60a5fa';

  const extraerConfig = (url: string) => {
    if (!url || !url.includes('?')) return { x: 0, y: 0, z: 1 };
    const params = new URLSearchParams(url.split('?')[1]);
    return {
      x: parseFloat(params.get('x') || '0'),
      y: parseFloat(params.get('y') || '0'),
      z: parseFloat(params.get('z') || '1')
    };
  };

  const formatearFechaDetalle = (valor: string) => {
    if (!valor) return '';
    return valor.split('-').reverse().join('/');
  };

  const formatearHoraDetalle = (valor: string) => valor ? valor.slice(0, 5) : '';
  const esVideo = (url: string) => /\.(mp4|webm|ogg|mov)(\?|#|$)/i.test(url);

  useEffect(() => {
    if (sesion) {
      setModoConfig(false);
      setConfirmarEliminar(false);
      setAviso('');
      setNotaRegistro(sesion.nota_registro || '');
      setMediaRegistro(null);
      setPreviewRegistro(sesion.multimedio_registro_ref || '');
      setNombre(sesion.nombre || '');
      setNota(sesion.nota || '');
      setFecha(sesion.fecha || '');
      setHoraInicio((sesion.hora_inicio || '').slice(0, 5));
      setHoraFin((sesion.hora_fin || '').slice(0, 5));
      setFoto(null);
      setPreviewFondo(sesion.foto_ref || '');
      setConfigFondo(extraerConfig(sesion.foto_ref || ''));
    }
  }, [sesion?.id]);

  useEffect(() => {
    if (mediaRegistro) {
      const url = URL.createObjectURL(mediaRegistro);
      setPreviewRegistro(url);
      return () => URL.revokeObjectURL(url);
    }
  }, [mediaRegistro]);

  useEffect(() => {
    if (foto) {
      const url = URL.createObjectURL(foto);
      setPreviewFondo(url);
      setConfigFondo({ x: 0, y: 0, z: 1 });
      return () => URL.revokeObjectURL(url);
    }
  }, [foto]);

  if (!sesion) return null;

  const subirArchivo = async (archivo: File, prefijo: string) => {
    const nombreArchivo = `${prefijo}-${Date.now()}-${archivo.name}`;
    const { error } = await supabase.storage.from('galeria_muiltimedia').upload(nombreArchivo, archivo);
    if (error) throw error;
    return supabase.storage.from('galeria_muiltimedia').getPublicUrl(nombreArchivo).data.publicUrl;
  };

  const guardarEstado = async (estado: 'completada' | 'faltante') => {
    try {
      setGuardando(true);
      let urlMedia = sesion.multimedio_registro_ref || '';
      if (mediaRegistro) urlMedia = await subirArchivo(mediaRegistro, 'sesion-registro');

      const cambios = {
        estado,
        nota_registro: notaRegistro || null,
        multimedio_registro_ref: urlMedia || null,
        fecha_registro: new Date().toISOString()
      };

      const { data, error } = await supabase.from('sesiones').update(cambios).eq('id', sesion.id).select().single();
      if (error) throw error;
      if (data) alActualizar(data as Sesion);
      setMediaRegistro(null);
      setAviso(estado === 'completada' ? 'Sesión marcada como completada. Ahora solo la verás desde el calendario.' : 'Sesión marcada como faltante. Ahora solo la verás desde el calendario.');
    } catch (err: any) {
      alert('No se pudo guardar el registro de la sesión: ' + err.message);
    } finally {
      setGuardando(false);
    }
  };

  const guardarConfiguracion = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setGuardando(true);
      let urlFoto = previewFondo;
      if (foto) urlFoto = await subirArchivo(foto, 'sesion-foto-edit');
      const finalUrlFondo = urlFoto ? `${urlFoto.split('?')[0]}?x=${configFondo.x}&y=${configFondo.y}&z=${configFondo.z}` : '';

      const cambios = {
        nombre,
        nota: nota || null,
        fecha,
        hora_inicio: horaInicio,
        hora_fin: horaFin,
        foto_ref: finalUrlFondo || null
      };

      const { data, error } = await supabase.from('sesiones').update(cambios).eq('id', sesion.id).select().single();
      if (error) throw error;
      if (data) alActualizar(data as Sesion);
      setModoConfig(false);
      setFoto(null);
    } catch (err: any) {
      alert('No se pudo modificar la sesión: ' + err.message);
    } finally {
      setGuardando(false);
    }
  };

  const eliminarSesion = async () => {
    try {
      setGuardando(true);
      const { error } = await supabase.from('sesiones').delete().eq('id', sesion.id);
      if (error) throw error;
      alEliminar(sesion.id);
    } catch (err: any) {
      alert('No se pudo eliminar la sesión: ' + err.message);
      setGuardando(false);
    }
  };

  const inputBase = {
    width: '100%',
    padding: '14px',
    borderRadius: '14px',
    border: `1px solid ${actual.borderColor}`,
    backgroundColor: actual.bg,
    color: actual.text,
    outline: 'none',
    boxSizing: 'border-box' as any,
    fontSize: '15px'
  };

  return (
    <div onClick={alCerrar} style={{ position: 'fixed', inset: 0, zIndex: 22000, backgroundColor: 'rgba(0,0,0,0.68)', backdropFilter: 'blur(12px)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '24px', animation: 'calendarFade 0.25s ease-out' }}>
      <div onClick={e => e.stopPropagation()} style={{ width: 'min(860px, 96vw)', maxHeight: '92vh', overflowY: 'auto', borderRadius: '34px', backgroundColor: actual.cardBg, color: actual.text, border: `1px solid ${actual.borderColor}`, boxShadow: '0 35px 100px rgba(0,0,0,0.65), 0 0 0 1px rgba(255,255,255,0.04) inset', animation: 'calendarPop 0.32s cubic-bezier(0.22, 1, 0.36, 1)' }}>
        <div style={{ position: 'relative', height: '230px', overflow: 'hidden', borderRadius: '34px 34px 0 0', backgroundColor: actual.bg }}>
          {sesion.foto_ref ? (
            <>
              <ImagenPortadaTarjeta url={sesion.foto_ref} />
              <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(90deg, rgba(0,0,0,0.68), rgba(0,0,0,0.22), rgba(0,0,0,0.68))' }} />
              <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: '90px', background: `linear-gradient(to bottom, rgba(0,0,0,0), ${actual.cardBg})` }} />
            </>
          ) : (
            <div style={{ position: 'absolute', inset: 0, background: `linear-gradient(135deg, ${colorSesion}35, ${actual.bg})` }} />
          )}

          <button onClick={alCerrar} style={{ position: 'absolute', top: 22, right: 22, width: '42px', height: '42px', borderRadius: '50%', border: 'none', backgroundColor: 'rgba(0,0,0,0.45)', color: '#fff', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 3 }}><X size={22}/></button>
          <button onClick={() => setModoConfig(!modoConfig)} style={{ position: 'absolute', top: 22, right: 74, width: '42px', height: '42px', borderRadius: '50%', border: 'none', backgroundColor: modoConfig ? colorSesion : 'rgba(0,0,0,0.45)', color: '#fff', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 3 }}><Settings size={20}/></button>

          <div style={{ position: 'absolute', left: '32px', right: '32px', bottom: '26px', zIndex: 2 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '10px' }}>
              <span style={{ width: '12px', height: '12px', borderRadius: '50%', backgroundColor: sesion.estado === 'completada' ? '#22c55e' : sesion.estado === 'faltante' ? '#ef4444' : colorSesion, boxShadow: `0 0 18px ${sesion.estado === 'faltante' ? '#ef4444' : colorSesion}` }} />
              <span style={{ fontSize: '12px', fontWeight: '900', letterSpacing: '1px', color: sesion.foto_ref ? '#fff' : actual.text, opacity: 0.82 }}>{materiaSesion?.nombre || 'Materia'}</span>
            </div>
            <h2 style={{ margin: 0, fontFamily: 'serif', fontSize: '38px', lineHeight: 1.05, color: sesion.foto_ref ? '#fff' : actual.text, textShadow: sesion.foto_ref ? '0 3px 18px rgba(0,0,0,0.65)' : 'none' }}>{sesion.nombre}</h2>
            <p style={{ margin: '10px 0 0 0', fontSize: '14px', fontWeight: '800', color: sesion.foto_ref ? '#e2e8f0' : actual.text, opacity: 0.82 }}>{formatearFechaDetalle(sesion.fecha)} · {formatearHoraDetalle(sesion.hora_inicio)} - {formatearHoraDetalle(sesion.hora_fin)}</p>
          </div>
        </div>

        <div style={{ padding: '30px 34px 36px 34px' }}>
          {!modoConfig ? (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '26px' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
                {aviso && (
                  <div style={{ padding: '14px 16px', borderRadius: '16px', backgroundColor: sesion.estado === 'faltante' ? 'rgba(239,68,68,0.13)' : 'rgba(34,197,94,0.13)', color: sesion.estado === 'faltante' ? '#ef4444' : '#22c55e', border: `1px solid ${sesion.estado === 'faltante' ? 'rgba(239,68,68,0.28)' : 'rgba(34,197,94,0.28)'}`, fontWeight: '900', fontSize: '13px', lineHeight: 1.35 }}>
                    {aviso}
                  </div>
                )}
                <div style={{ padding: '18px', borderRadius: '20px', backgroundColor: actual.bg, border: `1px solid ${actual.borderColor}` }}>
                  <h3 style={{ margin: '0 0 8px 0', fontFamily: 'serif', fontSize: '22px' }}>Información</h3>
                  <p style={{ margin: 0, opacity: 0.68, lineHeight: 1.45 }}>{sesion.nota || 'Sin nota de la sesión.'}</p>
                  {sesion.estado && (
                    <div style={{ marginTop: '14px', display: 'inline-flex', padding: '8px 12px', borderRadius: '999px', backgroundColor: sesion.estado === 'completada' ? 'rgba(34,197,94,0.13)' : 'rgba(239,68,68,0.13)', color: sesion.estado === 'completada' ? '#22c55e' : '#ef4444', fontSize: '12px', fontWeight: '900', letterSpacing: '0.7px' }}>
                      {sesion.estado === 'completada' ? 'COMPLETADA' : 'FALTANTE'}
                    </div>
                  )}
                </div>

                <div>
                  <label style={{ fontSize: '12px', opacity: 0.55, fontWeight: '900', letterSpacing: '0.8px', display: 'block', marginBottom: '10px' }}>NOTA DEL REGISTRO</label>
                  <textarea value={notaRegistro} onChange={e => setNotaRegistro(e.target.value)} placeholder="Agrega cómo fue la sesión, qué viste o por qué faltaste..." style={{ ...inputBase, minHeight: '150px', resize: 'none', fontFamily: 'inherit' }} />
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
                <div style={{ padding: '18px', borderRadius: '20px', backgroundColor: actual.bg, border: `1px solid ${actual.borderColor}` }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
                    <label style={{ fontSize: '12px', opacity: 0.55, fontWeight: '900', letterSpacing: '0.8px' }}>FOTO O VIDEO</label>
                    <label style={{ cursor: 'pointer', color: '#60a5fa', fontSize: '13px', fontWeight: '900' }}>
                      Agregar <input hidden type="file" accept="image/*,video/*" onChange={e => setMediaRegistro(e.target.files?.[0] || null)} />
                    </label>
                  </div>
                  <div style={{ height: '230px', borderRadius: '18px', overflow: 'hidden', backgroundColor: 'rgba(0,0,0,0.08)', border: `1px dashed ${actual.borderColor}`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    {previewRegistro ? (
                      esVideo(previewRegistro) || mediaRegistro?.type.startsWith('video') ? (
                        <video src={previewRegistro} controls style={{ width: '100%', height: '100%', objectFit: 'contain', backgroundColor: '#000' }} />
                      ) : (
                        <img src={previewRegistro.split('?')[0]} draggable={false} style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
                      )
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '10px', opacity: 0.35 }}>
                        <Video size={36}/>
                        <span style={{ fontWeight: '800', fontSize: '13px' }}>Sin evidencia</span>
                      </div>
                    )}
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                  <button disabled={guardando} onClick={() => guardarEstado('completada')} style={{ padding: '16px', borderRadius: '16px', border: 'none', backgroundColor: '#22c55e', color: '#fff', fontWeight: '900', cursor: 'pointer', opacity: guardando ? 0.55 : 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}><CheckCircle size={18}/> COMPLETADA</button>
                  <button disabled={guardando} onClick={() => guardarEstado('faltante')} style={{ padding: '16px', borderRadius: '16px', border: 'none', backgroundColor: '#ef4444', color: '#fff', fontWeight: '900', cursor: 'pointer', opacity: guardando ? 0.55 : 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}><X size={18}/> FALTANTE</button>
                </div>
              </div>
            </div>
          ) : (
            <form onSubmit={guardarConfiguracion} style={{ display: 'flex', flexDirection: 'column', gap: '22px' }}>
              <h3 style={{ margin: 0, fontFamily: 'serif', fontSize: '26px' }}>Configurar sesión</h3>
              <div>
                <label style={{ fontSize: '12px', opacity: 0.55, fontWeight: '900', letterSpacing: '0.8px', display: 'block', marginBottom: '8px' }}>NOMBRE</label>
                <input required value={nombre} onChange={e => setNombre(e.target.value)} style={inputBase} />
              </div>
              <div>
                <label style={{ fontSize: '12px', opacity: 0.55, fontWeight: '900', letterSpacing: '0.8px', display: 'block', marginBottom: '8px' }}>NOTA / SALÓN</label>
                <textarea value={nota} onChange={e => setNota(e.target.value)} style={{ ...inputBase, minHeight: '90px', resize: 'none', fontFamily: 'inherit' }} />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '14px' }}>
                <div>
                  <label style={{ fontSize: '12px', opacity: 0.55, fontWeight: '900', letterSpacing: '0.8px', display: 'block', marginBottom: '8px' }}>FECHA</label>
                  <input required type="date" value={fecha} onChange={e => setFecha(e.target.value)} style={inputBase} />
                </div>
                <div>
                  <label style={{ fontSize: '12px', opacity: 0.55, fontWeight: '900', letterSpacing: '0.8px', display: 'block', marginBottom: '8px' }}>INICIO</label>
                  <input required type="time" value={horaInicio} onChange={e => setHoraInicio(e.target.value)} style={inputBase} />
                </div>
                <div>
                  <label style={{ fontSize: '12px', opacity: 0.55, fontWeight: '900', letterSpacing: '0.8px', display: 'block', marginBottom: '8px' }}>FIN</label>
                  <input required type="time" value={horaFin} onChange={e => setHoraFin(e.target.value)} style={inputBase} />
                </div>
              </div>

              <div style={{ backgroundColor: actual.bg, padding: '18px', borderRadius: '20px', border: `1px solid ${actual.borderColor}` }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
                  <label style={{ fontSize: '12px', opacity: 0.55, fontWeight: '900', letterSpacing: '0.8px' }}>FOTO DE LA SESIÓN</label>
                  <label style={{ cursor: 'pointer', color: '#60a5fa', fontSize: '13px', fontWeight: '900' }}>
                    Cambiar <input hidden type="file" accept="image/*" onChange={e => setFoto(e.target.files?.[0] || null)} />
                  </label>
                </div>
                {previewFondo ? (
                  <EditorImagenInteractiva preview={previewFondo} config={configFondo} setConfig={setConfigFondo} shape="fondo" actual={actual} />
                ) : (
                  <div style={{ width: '100%', aspectRatio: '21/9', borderRadius: '16px', border: `2px dashed ${actual.borderColor}`, display: 'flex', alignItems: 'center', justifyContent: 'center', opacity: 0.35 }}><ImageIcon size={42}/></div>
                )}
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <button disabled={guardando} type="submit" style={{ padding: '16px', borderRadius: '16px', border: 'none', backgroundColor: actual.text, color: actual.bg, fontWeight: '900', cursor: 'pointer', opacity: guardando ? 0.55 : 1 }}>{guardando ? 'GUARDANDO...' : 'GUARDAR CAMBIOS'}</button>
                {confirmarEliminar ? (
                  <button disabled={guardando} type="button" onClick={eliminarSesion} style={{ padding: '16px', borderRadius: '16px', border: 'none', backgroundColor: '#ef4444', color: '#fff', fontWeight: '900', cursor: 'pointer', opacity: guardando ? 0.55 : 1 }}>CONFIRMAR ELIMINAR</button>
                ) : (
                  <button type="button" onClick={() => setConfirmarEliminar(true)} style={{ padding: '16px', borderRadius: '16px', border: '1px solid #ef4444', backgroundColor: 'transparent', color: '#ef4444', fontWeight: '900', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}><Trash2 size={18}/> ELIMINAR</button>
                )}
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};

const ModalConfigCuatrimestre = ({ abierto, alCerrar, inicio, setInicio, fin, setFin, actual }: any) => {
  const [tempInicio, setTempInicio] = useState(inicio);
  const [tempFin, setTempFin] = useState(fin);

  useEffect(() => { setTempInicio(inicio); setTempFin(fin); }, [inicio, fin, abierto]);

  if (!abierto) return null;

  const handleGuardar = () => {
    setInicio(tempInicio);
    setFin(tempFin);
    localStorage.setItem('inicioCuatri', tempInicio);
    localStorage.setItem('finCuatri', tempFin);
    alCerrar();
  };

  return (
    <div style={{ position: 'fixed', top: 0, left: 0, width: '100vw', height: '100vh', backgroundColor: 'rgba(0,0,0,0.7)', zIndex: 11000, display: 'flex', justifyContent: 'center', alignItems: 'center', backdropFilter: 'blur(5px)', animation: 'fadeIn 0.3s' }}>
      <div style={{ backgroundColor: actual.cardBg, padding: '30px', borderRadius: '20px', width: '350px', boxShadow: '0 20px 60px rgba(0,0,0,0.5)', position: 'relative', color: actual.text, border: `1px solid ${actual.borderColor}` }}>
        <h3 style={{ margin: '0 0 20px 0', fontFamily: 'serif', fontSize: '22px' }}>Configurar Cuatrimestre</h3>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
          <div>
            <label style={{ fontSize: '12px', opacity: 0.6, display: 'block', marginBottom: '8px' }}>INICIO DE CUATRIMESTRE</label>
            <input type="date" value={tempInicio} onChange={e => setTempInicio(e.target.value)} style={{ width: '100%', padding: '10px', borderRadius: '8px', border: `1px solid ${actual.borderColor}`, backgroundColor: actual.bg, color: actual.text, outline: 'none' }} />
          </div>
          <div>
            <label style={{ fontSize: '12px', opacity: 0.6, display: 'block', marginBottom: '8px' }}>FIN DE CUATRIMESTRE</label>
            <input type="date" value={tempFin} onChange={e => setTempFin(e.target.value)} style={{ width: '100%', padding: '10px', borderRadius: '8px', border: `1px solid ${actual.borderColor}`, backgroundColor: actual.bg, color: actual.text, outline: 'none' }} />
          </div>
        </div>
        <div style={{ display: 'flex', gap: '10px', marginTop: '25px' }}>
          <button onClick={alCerrar} style={{ flex: 1, padding: '10px', borderRadius: '8px', border: `1px solid ${actual.borderColor}`, backgroundColor: actual.bg, color: actual.text, cursor: 'pointer', fontWeight: 'bold' }}>Cancelar</button>
          <button onClick={handleGuardar} style={{ flex: 1, padding: '10px', borderRadius: '8px', border: 'none', backgroundColor: actual.text, color: actual.bg, fontWeight: 'bold', cursor: 'pointer' }}>Guardar</button>
        </div>
      </div>
    </div>
  );
};

const VistaPendienteDetalle = ({ pendienteInicial, volver, actual, obtenerPendientes }: any) => {
  const [pendiente, setPendiente] = useState<Pendiente>(pendienteInicial);
  const [procesos, setProcesos] = useState<Proceso[]>([]);
  const [nota, setNota] = useState(''); const [media, setMedia] = useState<File|null>(null); const [audio, setAudio] = useState<File|null>(null);
  const [guardando, setGuardando] = useState(false); 
  
  const [modalCalificacion, setModalCalificacion] = useState(false); 
  const [calificacion, setCalificacion] = useState('');
  const [notaFinal, setNotaFinal] = useState('');
  const [mediaFinal, setMediaFinal] = useState<File|null>(null);
  
  const [modalConfigAbierto, setModalConfigAbierto] = useState(false);

  useEffect(() => { cargarProcesos(); }, [pendiente.id]);
  async function cargarProcesos() { const { data } = await supabase.from('procesos').select('*').eq('pendiente_id', pendiente.id).order('fecha_registro', { ascending: true }); if (data) setProcesos(data as Proceso[]); }

  const agregarProceso = async () => {
    if (!nota && !media && !audio) return; setGuardando(true); let urlMedia = ''; let urlAudio = '';
    if (media) { const nm = `proceso-media-${Date.now()}-${media.name}`; await supabase.storage.from('galeria_muiltimedia').upload(nm, media); urlMedia = supabase.storage.from('galeria_muiltimedia').getPublicUrl(nm).data.publicUrl; }
    if (audio) { const na = `proceso-audio-${Date.now()}-${audio.name}`; await supabase.storage.from('galeria_muiltimedia').upload(na, audio); urlAudio = supabase.storage.from('galeria_muiltimedia').getPublicUrl(na).data.publicUrl; }
    await supabase.from('procesos').insert([{ pendiente_id: pendiente.id, nota_texto: nota, multimedio_ref: urlMedia, audio_ref: urlAudio }]);
    setNota(''); setMedia(null); setAudio(null); await cargarProcesos(); setGuardando(false);
  };

  const finalizarPendiente = async () => { 
    setGuardando(true);
    let urlMediaFinal = '';
    if (mediaFinal) {
      const nm = `final-media-${Date.now()}-${mediaFinal.name}`;
      await supabase.storage.from('galeria_muiltimedia').upload(nm, mediaFinal);
      urlMediaFinal = supabase.storage.from('galeria_muiltimedia').getPublicUrl(nm).data.publicUrl;
    }

    const updates = { 
      calificacion_obtenida: parseFloat(calificacion),
      nota_final: notaFinal || null,
      multimedio_final_ref: urlMediaFinal || null
    };

    const { error } = await supabase.from('pendientes').update(updates).eq('id', pendiente.id); 
    setGuardando(false);
    
    if (!error) {
      setModalCalificacion(false); 
      setPendiente({ ...pendiente, ...updates });
      obtenerPendientes(); 
    } else {
      alert("Error al finalizar: " + error.message);
    }
  };

  const guardarPendienteEditado = async ({ id, nombre, fecha, foto, previewFondoBase, configFondo }: any) => {
    let urlFoto = previewFondoBase;
    if (foto) { 
      const name = `pend-foto-${Date.now()}-${foto.name}`; 
      await supabase.storage.from('galeria_muiltimedia').upload(name, foto); 
      urlFoto = supabase.storage.from('galeria_muiltimedia').getPublicUrl(name).data.publicUrl; 
    }
    const finalUrlFondo = urlFoto ? `${urlFoto.split('?')[0]}?x=${configFondo.x}&y=${configFondo.y}&z=${configFondo.z}` : '';

    const { data, error } = await supabase.from('pendientes').update({ nombre, fecha, foto_encabezado_ref: finalUrlFondo }).eq('id', id).select();
    if (!error && data) {
      setPendiente(data[0] as Pendiente);
      obtenerPendientes();
    } else alert("Error: " + error?.message);
  };

  const eliminarPendiente = async (id: string) => {
    const { error } = await supabase.from('pendientes').delete().eq('id', id);
    if (!error) { obtenerPendientes(); volver(); } else alert("Error al eliminar: " + error.message);
  };

  const isTerminado = pendiente.calificacion_obtenida !== null;

  return (
    <div style={{ position: 'fixed', top: 0, left: 0, width: '100vw', height: '100vh', backgroundColor: actual.bg, color: actual.text, zIndex: 1000, overflowY: 'auto', animation: 'fadeIn 0.3s ease-out' }}>
      
      <ModalGestorPendiente abierto={modalConfigAbierto} alCerrar={() => setModalConfigAbierto(false)} alGuardar={guardarPendienteEditado} alEliminar={eliminarPendiente} actual={actual} pendienteExistente={pendiente} />

      <div style={{ padding: '30px 2vw', borderBottom: `1px solid ${actual.borderColor}`, display: 'flex', justifyContent: 'space-between', alignItems: 'center', position: 'sticky', top: 0, backgroundColor: 'rgba('+(actual.bg==='#000000'?'0,0,0':'255,255,255')+', 0.8)', backdropFilter: 'blur(10px)', zIndex: 50 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '20px' }}>
          <button onClick={volver} style={{ background: 'none', border: 'none', color: actual.text, cursor: 'pointer', display: 'flex', alignItems: 'center' }}><ArrowLeft size={24} /></button>
          
          <div style={{ width: '50px', height: '50px', borderRadius: '50%', overflow: 'hidden', border: `2px solid ${actual.borderColor}`, position: 'relative' }}>
             {pendiente.foto_encabezado_ref && <ImagenConfigurada url={pendiente.foto_encabezado_ref} tipo="fondo" style={{ width: '100%', height: '100%' }} />}
          </div>

          <div><h2 style={{ margin: 0, fontFamily: 'serif', fontSize: '24px' }}>{pendiente.nombre}</h2><span style={{ fontSize: '12px', opacity: 0.6 }}>{isTerminado ? `Calificación: ${pendiente.calificacion_obtenida}` : `Programado para: ${pendiente.fecha.split('-').reverse().join('/')}`}</span></div>
        </div>
        
        <div style={{ display: 'flex', gap: '10px' }}>
           <button onClick={() => setModalConfigAbierto(true)} style={{ background: 'transparent', border: `1px solid ${actual.borderColor}`, color: actual.text, width: '40px', height: '40px', borderRadius: '12px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', transition: 'all 0.2s' }} onMouseEnter={e => e.currentTarget.style.backgroundColor = 'rgba(156, 163, 175, 0.2)'} onMouseLeave={e => e.currentTarget.style.backgroundColor = 'transparent'}>
              <Settings size={18} />
           </button>
           {!isTerminado && <button onClick={() => setModalCalificacion(true)} style={{ backgroundColor: '#10b981', color: '#fff', border: 'none', padding: '10px 20px', borderRadius: '12px', fontWeight: 'bold', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '8px' }}><CheckCircle size={18}/> FINALIZAR TAREA</button>}
        </div>
      </div>

      <div style={{ maxWidth: '800px', margin: '40px auto', padding: '0 20px' }}>
        {!isTerminado && (
          <div style={{ backgroundColor: actual.cardBg, padding: '20px', borderRadius: '20px', border: `1px solid ${actual.borderColor}`, boxShadow: actual.cardShadow, marginBottom: '40px' }}>
             <textarea value={nota} onChange={e => setNota(e.target.value)} placeholder="Escribe una nota, apunte o avance..." style={{ width: '100%', minHeight: '80px', backgroundColor: 'transparent', border: 'none', color: actual.text, outline: 'none', resize: 'none', fontSize: '15px' }} />
             <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '15px', paddingTop: '15px', borderTop: `1px solid ${actual.borderColor}` }}>
                <div style={{ display: 'flex', gap: '15px' }}>
                  <label style={{ cursor: 'pointer', color: media ? '#60a5fa' : actual.text, opacity: media ? 1 : 0.6, display: 'flex', alignItems: 'center', gap: '5px', fontSize: '12px' }}><Video size={18}/> {media ? 'Media cargada' : 'Foto/Video'} <input type="file" hidden accept="image/*,video/*" onChange={e => setMedia(e.target.files?.[0]||null)}/></label>
                  <label style={{ cursor: 'pointer', color: audio ? '#f43f5e' : actual.text, opacity: audio ? 1 : 0.6, display: 'flex', alignItems: 'center', gap: '5px', fontSize: '12px' }}><Mic size={18}/> {audio ? 'Audio cargado' : 'Audio'} <input type="file" hidden accept="audio/*" onChange={e => setAudio(e.target.files?.[0]||null)}/></label>
                </div>
                <button onClick={agregarProceso} disabled={guardando || (!nota && !media && !audio)} style={{ backgroundColor: actual.text, color: actual.bg, border: 'none', borderRadius: '50%', width: '40px', height: '40px', display: 'flex', justifyContent: 'center', alignItems: 'center', cursor: 'pointer', opacity: guardando ? 0.5 : 1 }}><Send size={18} /></button>
             </div>
          </div>
        )}

        <div style={{ display: 'flex', flexDirection: 'column', gap: '30px' }}>
          {procesos.map((proc, index) => (
             <div key={proc.id} style={{ display: 'flex', gap: '20px', animation: 'fadeIn 0.4s' }}>
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}><div style={{ width: '12px', height: '12px', borderRadius: '50%', backgroundColor: actual.text, opacity: 0.3 }} />{index !== procesos.length - 1 && <div style={{ width: '2px', flex: 1, backgroundColor: actual.borderColor, margin: '10px 0' }} />}</div>
                <div style={{ flex: 1, backgroundColor: actual.cardBg, padding: '20px', borderRadius: '0 20px 20px 20px', border: `1px solid ${actual.borderColor}` }}>
                   <span style={{ fontSize: '11px', opacity: 0.5, marginBottom: '10px', display: 'block' }}>{new Date(proc.fecha_registro).toLocaleString()}</span>
                   {proc.nota_texto && <p style={{ margin: '0 0 15px 0', lineHeight: '1.6' }}>{proc.nota_texto}</p>}
                   {proc.multimedio_ref && ( <div style={{ borderRadius: '12px', overflow: 'hidden', marginBottom: '10px' }}>{proc.multimedio_ref.match(/\.(mp4|webm|ogg)$/i) ? <video src={proc.multimedio_ref} controls style={{ width: '100%', maxHeight: '300px', backgroundColor: '#000' }}/> : <img src={proc.multimedio_ref} draggable={false} style={{ width: '100%', maxHeight: '300px', objectFit: 'cover' }}/>}</div> )}
                   {proc.audio_ref && <audio src={proc.audio_ref} controls style={{ width: '100%', height: '40px' }}/>}
                </div>
             </div>
          ))}
          {procesos.length === 0 && <p style={{ textAlign: 'center', opacity: 0.5, fontStyle: 'italic' }}>Aún no hay procesos registrados en esta tarea.</p>}
        </div>
      </div>

      {modalCalificacion && (
        <div style={{ position: 'fixed', top: 0, left: 0, width: '100vw', height: '100vh', backgroundColor: 'rgba(0,0,0,0.8)', zIndex: 11000, display: 'flex', justifyContent: 'center', alignItems: 'center', backdropFilter: 'blur(5px)', animation: 'fadeIn 0.3s' }}>
           <div style={{ backgroundColor: actual.cardBg, padding: '30px', borderRadius: '20px', width: '450px', border: `1px solid ${actual.borderColor}`, boxShadow: '0 20px 60px rgba(0,0,0,0.5)' }}>
              <h3 style={{ margin: '0 0 25px 0', fontFamily: 'serif', textAlign: 'center', fontSize: '24px' }}>Finalizar Tarea</h3>
              
              <label style={{ fontSize: '12px', opacity: 0.6, display: 'block', marginBottom: '8px', fontWeight: 'bold' }}>CALIFICACIÓN OBTENIDA</label>
              <input type="number" placeholder="Ej. 10" value={calificacion} onChange={e=>setCalificacion(e.target.value)} style={{ width: '100%', padding: '15px', fontSize: '24px', textAlign: 'center', borderRadius: '12px', border: `1px solid ${actual.borderColor}`, backgroundColor: actual.bg, color: actual.text, marginBottom: '25px', outline: 'none', boxSizing: 'border-box' }} />
              
              <label style={{ fontSize: '12px', opacity: 0.6, display: 'block', marginBottom: '8px', fontWeight: 'bold' }}>NOTA FINAL (Para el feed - Opcional)</label>
              <textarea placeholder="¿Qué tal te fue? Un breve resumen o comentario..." value={notaFinal} onChange={e=>setNotaFinal(e.target.value)} style={{ width: '100%', padding: '15px', minHeight: '100px', borderRadius: '12px', border: `1px solid ${actual.borderColor}`, backgroundColor: actual.bg, color: actual.text, marginBottom: '15px', outline: 'none', resize: 'none', boxSizing: 'border-box', fontFamily: 'inherit', fontSize: '14px' }} />

              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '30px' }}>
                 <label style={{ cursor: 'pointer', color: mediaFinal ? '#60a5fa' : actual.text, opacity: mediaFinal ? 1 : 0.6, display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', border: `1px solid ${actual.borderColor}`, padding: '10px 15px', borderRadius: '12px', backgroundColor: actual.bg }}>
                   <ImageIcon size={18}/> {mediaFinal ? 'Media lista para publicar' : 'Adjuntar Imagen/Video Final'}
                   <input type="file" hidden accept="image/*,video/*" onChange={e => setMediaFinal(e.target.files?.[0]||null)}/>
                 </label>
                 {mediaFinal && <button onClick={() => setMediaFinal(null)} style={{ background: 'none', border: 'none', color: '#f87171', cursor: 'pointer', display: 'flex' }}><X size={20}/></button>}
              </div>

              <div style={{ display: 'flex', gap: '15px' }}>
                 <button onClick={() => setModalCalificacion(false)} style={{ flex: 1, padding: '15px', borderRadius: '12px', border: `1px solid ${actual.borderColor}`, cursor: 'pointer', backgroundColor: 'transparent', color: actual.text, fontWeight: 'bold' }}>Cancelar</button>
                 <button onClick={finalizarPendiente} disabled={!calificacion || guardando} style={{ flex: 2, padding: '15px', borderRadius: '12px', border: 'none', cursor: 'pointer', backgroundColor: '#10b981', color: '#fff', fontWeight: 'bold', opacity: (!calificacion || guardando) ? 0.5 : 1, display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '8px' }}>
                    {guardando ? 'Publicando...' : <><Send size={18}/> Finalizar y Publicar</>}
                 </button>
              </div>
           </div>
        </div>
      )}
    </div>
  );
};

// =====================================================================
// VISTA: DETALLE DE LA MATERIA
// =====================================================================
const VistaMateriaDetalle = ({ materia, volver, actual, tema, setTema, abrirConfig, pendienteInicial, limpiarPendienteInicial, medios, abrirMedio }: any) => {
  const [pendientes, setPendientes] = useState<Pendiente[]>([]);
  const [sesiones, setSesiones] = useState<Sesion[]>([]);
  const [modalPendiente, setModalPendiente] = useState(false);
  const [modalSesion, setModalSesion] = useState(false);
  const [modalCalendarioSesiones, setModalCalendarioSesiones] = useState(false);
  const [sesionSeleccionada, setSesionSeleccionada] = useState<Sesion | null>(null);
  const [pendienteSeleccionado, setPendienteSeleccionado] = useState<Pendiente | null>(pendienteInicial || null);
  const [mediosMateria, setMediosMateria] = useState<MedioGaleria[]>([]);
  const [menuVisible, setMenuVisible] = useState(false);
  const pendientesScrollRef = useRef<HTMLDivElement>(null);
  const sesionesScrollRef = useRef<HTMLDivElement>(null);
  const pendientesZonaRef = useRef<HTMLDivElement>(null);
  const sesionesZonaRef = useRef<HTMLDivElement>(null);
  const galeriaMateriaRef = useRef<HTMLDivElement>(null);
  const archivoMateriaInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => { obtenerPendientes(); obtenerSesiones(); obtenerMediosMateria(); }, [materia.id]);

  useEffect(() => {
    const galeria = galeriaMateriaRef.current;
    if (!galeria) return;
    const handleWheel = (e: WheelEvent) => {
      if (e.deltaY !== 0) {
        e.preventDefault();
        e.stopPropagation();
        galeria.scrollLeft += e.deltaY;
      }
    };
    galeria.addEventListener('wheel', handleWheel, { passive: false });
    return () => galeria.removeEventListener('wheel', handleWheel);
  }, [materia.id, mediosMateria.length]);

  useEffect(() => {
    const prepararScrollInterno = (zonaRef: any, scrollRef: any, zona: 'izquierda' | 'derecha') => {
      const elemento = zonaRef.current;
      if (!elemento) return undefined;

      const manejarRueda = (event: WheelEvent) => {
        const rect = elemento.getBoundingClientRect();
        const x = event.clientX - rect.left;
        const estaEnZona = zona === 'izquierda' ? x <= rect.width / 2 : x >= rect.width / 2;
        if (!estaEnZona) return;

        event.preventDefault();
        event.stopPropagation();
        if (event.stopImmediatePropagation) event.stopImmediatePropagation();

        if (scrollRef.current) {
          scrollRef.current.scrollTop += event.deltaY;
        }
      };

      elemento.addEventListener('wheel', manejarRueda, { passive: false, capture: true });
      return () => elemento.removeEventListener('wheel', manejarRueda, { capture: true } as any);
    };

    const limpiarPendientes = prepararScrollInterno(pendientesZonaRef, pendientesScrollRef, 'derecha');
    const limpiarSesiones = prepararScrollInterno(sesionesZonaRef, sesionesScrollRef, 'izquierda');

    return () => {
      if (limpiarPendientes) limpiarPendientes();
      if (limpiarSesiones) limpiarSesiones();
    };
  }, []);

  async function obtenerPendientes() {
    const { data, error } = await supabase.from('pendientes').select('*').eq('materia_id', materia.id).order('fecha', { ascending: true });
    if (!error) setPendientes(data as Pendiente[]);
  }

  async function obtenerSesiones() {
    const { data, error } = await supabase.from('sesiones').select('*').eq('materia_id', materia.id).order('fecha', { ascending: true }).order('hora_inicio', { ascending: true });
    if (!error) setSesiones((data || []) as Sesion[]);
    else console.error('Error al cargar sesiones:', error.message);
  }

  async function obtenerMediosMateria() {
    const { data, error } = await supabase.from('galerias_materias').select('*').eq('materia_id', materia.id).order('posicion', { ascending: true });
    if (!error) setMediosMateria((data || []) as MedioGaleria[]);
    else {
      console.error('Error al cargar galería de materia:', error.message);
      setMediosMateria([]);
    }
  }

  const subirArchivoMateria = async (e: any) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const orientacion = await detectarOrientacionArchivo(file);
      const name = `materia-${materia.id}-${Date.now()}-${file.name}`;
      const { error: uploadError } = await supabase.storage.from('galeria_muiltimedia').upload(name, file);
      if (uploadError) throw uploadError;
      const url = supabase.storage.from('galeria_muiltimedia').getPublicUrl(name).data.publicUrl;
      const { error } = await supabase.from('galerias_materias').insert([{
        materia_id: materia.id,
        archivo: url,
        formato: file.type.startsWith('video') ? 'video' : 'foto',
        orientacion,
        posicion: mediosMateria.length
      }]);
      if (error) throw error;
      await obtenerMediosMateria();
    } catch (err: any) {
      alert('No se pudo guardar en la galería de la materia: ' + err.message);
    } finally {
      e.target.value = '';
    }
  };

  const eliminarMedioMateria = async (medio: MedioGaleria) => {
    const confirmar = window.confirm('¿Eliminar este archivo de la galería de esta materia?');
    if (!confirmar) return;
    try {
      const nombreArchivo = medio.archivo.split('/').pop()?.split('?')[0];
      if (nombreArchivo) await supabase.storage.from('galeria_muiltimedia').remove([nombreArchivo]);
      const { error } = await supabase.from('galerias_materias').delete().eq('id', medio.id);
      if (error) throw error;
      setMediosMateria(prev => prev.filter(item => item.id !== medio.id));
    } catch (err: any) {
      alert('No se pudo eliminar el archivo: ' + err.message);
    }
  };

  const crearPendiente = async ({ nombre, fecha, foto, previewFondoBase, configFondo }: any) => {
    try {
      let urlFoto = previewFondoBase;
      if (foto) { 
        const name = `pend-foto-${Date.now()}-${foto.name}`; 
        await supabase.storage.from('galeria_muiltimedia').upload(name, foto); 
        urlFoto = supabase.storage.from('galeria_muiltimedia').getPublicUrl(name).data.publicUrl; 
      }
      const finalUrlFondo = urlFoto ? `${urlFoto.split('?')[0]}?x=${configFondo.x}&y=${configFondo.y}&z=${configFondo.z}` : '';

      await supabase.from('pendientes').insert([{ materia_id: materia.id, nombre, fecha, foto_encabezado_ref: finalUrlFondo, calificacion_obtenida: null }]);
      await obtenerPendientes();
    } catch (err: any) { alert("No se pudo guardar: " + err.message); }
  };

  const crearSesion = async ({ nombre, nota, horaInicio, horaFin, fecha, foto, previewFondoBase, configFondo }: any) => {
    try {
      let urlFoto = previewFondoBase;
      if (foto) {
        const name = `sesion-foto-${Date.now()}-${foto.name}`;
        const { error: uploadError } = await supabase.storage.from('galeria_muiltimedia').upload(name, foto);
        if (uploadError) throw uploadError;
        urlFoto = supabase.storage.from('galeria_muiltimedia').getPublicUrl(name).data.publicUrl;
      }
      const finalUrlFondo = urlFoto ? `${urlFoto.split('?')[0]}?x=${configFondo.x}&y=${configFondo.y}&z=${configFondo.z}` : '';

      const nuevaSesion = {
        materia_id: materia.id,
        nombre,
        nota: nota || null,
        hora_inicio: horaInicio,
        hora_fin: horaFin,
        fecha,
        foto_ref: finalUrlFondo || null,
        created_at: new Date().toISOString()
      };

      const { data, error } = await supabase.from('sesiones').insert([nuevaSesion]).select().single();
      if (error) throw error;

      if (data) {
        setSesiones(prev => [...prev, data as Sesion].sort((a, b) => {
          const fechaA = `${a.fecha || ''} ${a.hora_inicio || ''}`;
          const fechaB = `${b.fecha || ''} ${b.hora_inicio || ''}`;
          return fechaA.localeCompare(fechaB);
        }));
      }
      await obtenerSesiones();
    } catch (err: any) {
      alert("No se pudo guardar la sesión: " + err.message);
    }
  };

  const formatearFecha = (fecha: string) => {
    if (!fecha) return '';
    return fecha.split('-').reverse().join('/');
  };

  const formatearHora = (hora: string) => {
    if (!hora) return '';
    return hora.slice(0, 5);
  };

  const handleVolverPendiente = () => {
    setPendienteSeleccionado(null);
    if (limpiarPendienteInicial) limpiarPendienteInicial();
  };

  if (pendienteSeleccionado) { 
    return <VistaPendienteDetalle pendienteInicial={pendienteSeleccionado} volver={handleVolverPendiente} actual={actual} obtenerPendientes={obtenerPendientes} />; 
  }

  const pendientesActivos = pendientes.filter(p => p.calificacion_obtenida === null);
  const pendientesRealizados = pendientes.filter(p => p.calificacion_obtenida !== null).sort((a, b) => new Date(b.fecha).getTime() - new Date(a.fecha).getTime());
  const sesionesVisibles = sesiones.filter(s => !s.estado);
  const alturaColumnasMateria = '520px';
  const totalTareasMateria = pendientes.length;
  const tareasHechasMateria = pendientesRealizados.length;
  const progresoMateria = totalTareasMateria === 0 ? 0 : Math.round((tareasHechasMateria / totalTareasMateria) * 100);
  const offsetMateria = 283 - (progresoMateria / 100) * 283;
  const colorProgresoMateria = progresoMateria >= 80 ? '#22c55e' : progresoMateria >= 60 ? '#3b82f6' : progresoMateria >= 40 ? '#f59e0b' : '#ef4444';

  return (
    <div style={{ minHeight: '100vh', backgroundColor: actual.bg, color: actual.text, animation: 'fadeIn 0.4s ease-out' }}>
      <ModalGestorPendiente abierto={modalPendiente} alCerrar={() => setModalPendiente(false)} alGuardar={crearPendiente} actual={actual} />
      <ModalGestorSesion abierto={modalSesion} alCerrar={() => setModalSesion(false)} alGuardar={crearSesion} actual={actual} />
      <ModalCalendarioSesiones abierto={modalCalendarioSesiones} alCerrar={() => setModalCalendarioSesiones(false)} sesiones={sesiones} materias={[materia]} actual={actual} titulo={`Calendario de ${materia.nombre}`} onSeleccionarSesion={setSesionSeleccionada} />
      <ModalDetalleSesion
        sesion={sesionSeleccionada}
        materia={materia}
        materias={[materia]}
        actual={actual}
        alCerrar={() => setSesionSeleccionada(null)}
        alActualizar={(actualizada: Sesion) => {
          setSesiones(prev => prev.map(s => s.id === actualizada.id ? actualizada : s).sort((a, b) => `${a.fecha || ''} ${a.hora_inicio || ''}`.localeCompare(`${b.fecha || ''} ${b.hora_inicio || ''}`)));
          setSesionSeleccionada(actualizada);
        }}
        alEliminar={(id: string) => {
          setSesiones(prev => prev.filter(s => s.id !== id));
          setSesionSeleccionada(null);
        }}
      />

      {/* AQUÍ ES DONDE SE APLICA LA SOLUCIÓN DEL ENCABEZADO "fondoBanner" */}
      <div style={{ position: 'relative', width: '100%', aspectRatio: '21 / 9', backgroundColor: '#000', overflow: 'hidden' }}>
        {materia.foto_encabezado_ref && ( 
          <ImagenConfigurada url={materia.foto_encabezado_ref} tipo="fondoBanner" style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', opacity: 0.8 }} /> 
        )}
        <div style={{ position: 'absolute', bottom: 0, left: 0, width: '100%', height: '250px', background: `linear-gradient(to bottom, rgba(0,0,0,0) 0%, ${actual.bg} 100%)`, pointerEvents: 'none' }} />
        
        <div style={{ position: 'absolute', top: '30px', left: '2vw', right: '2vw', display: 'flex', justifyContent: 'space-between', zIndex: 10 }}>
           <button onClick={volver} style={{ background: 'rgba(0,0,0,0.4)', backdropFilter: 'blur(10px)', border: 'none', borderRadius: '50%', width: '45px', height: '45px', display: 'flex', justifyContent: 'center', alignItems: 'center', color: '#fff', cursor: 'pointer' }}><ArrowLeft size={24} /></button>
           
           <div 
             onMouseEnter={() => setMenuVisible(true)}
             onMouseLeave={() => setMenuVisible(false)}
             style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '10px' }}
           >
             <button onClick={() => setTema(tema === 'dia' ? 'tarde' : tema === 'tarde' ? 'noche' : 'dia')} style={{ background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(10px)', border: 'none', borderRadius: '20px', padding: '10px 18px', color: '#fff', cursor: 'pointer' }}>
               {tema === 'dia' ? <Sun size={18}/> : tema === 'tarde' ? <Sunset size={18}/> : <Moon size={18}/>}
             </button>
             
             <div style={{
                opacity: menuVisible ? 1 : 0,
                transform: menuVisible ? 'translateY(0)' : 'translateY(-10px)',
                transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
                pointerEvents: menuVisible ? 'auto' : 'none'
             }}>
               <button onClick={abrirConfig} style={{ background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(10px)', border: 'none', borderRadius: '50%', width: '42px', height: '42px', color: '#fff', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                 <Settings size={18}/>
               </button>
             </div>
           </div>
        </div>

        <div style={{ position: 'absolute', bottom: '20px', left: '2vw', display: 'flex', alignItems: 'flex-end', gap: '30px', zIndex: 10 }}>
          <div style={{ width: '160px', height: '160px', borderRadius: '30px', overflow: 'hidden', border: `6px solid ${actual.bg}`, backgroundColor: actual.bg, boxShadow: '0 20px 40px rgba(0,0,0,0.3)', flexShrink: 0 }}>
            {materia.foto_perfil_ref ? <ImagenConfigurada url={materia.foto_perfil_ref} tipo="perfil" tamañoContenedor={160} style={{ width: '100%', height: '100%' }} /> : <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '50px', color: actual.text }}>{materia.nombre.charAt(0)}</div>}
          </div>
          <div style={{ paddingBottom: '15px' }}>
            <h1 style={{ margin: 0, fontSize: '56px', fontWeight: '800', fontFamily: 'serif', letterSpacing: '-1px', textShadow: '0 4px 20px rgba(0,0,0,0.1)' }}>{materia.nombre}</h1>
          </div>
        </div>
      </div>

      <div style={{ padding: '50px 2vw', maxWidth: '1800px', margin: '0 auto', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '60px', alignItems: 'start' }}>
         <section>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '22px' }}><h2 style={{ fontFamily: 'serif', fontSize: '28px', margin: 0, color: actual.text, fontWeight: 800 }}>Pendientes</h2><button onClick={() => setModalPendiente(true)} style={{ background: 'none', border: 'none', color: actual.text, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '5px', opacity: 0.6 }}><Plus size={18}/> AÑADIR</button></div>
            
            <div ref={pendientesZonaRef} style={{ position: 'relative', height: alturaColumnasMateria, overflow: 'hidden' }}>
              <div ref={pendientesScrollRef} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(350px, 1fr))', gap: '20px', height: '100%', overflowY: 'hidden', paddingRight: '6px', paddingTop: '0', paddingBottom: '44px', scrollbarWidth: 'none' }}>
               {pendientesActivos.map(pend => (
                  <div key={pend.id} onClick={() => setPendienteSeleccionado(pend)} style={{ position: 'relative', height: '180px', borderRadius: '20px', overflow: 'hidden', backgroundColor: actual.cardBg, border: `1px solid ${actual.borderColor}`, cursor: 'pointer', display: 'flex', flexDirection: 'column', transition: 'transform 0.2s', flexShrink: 0 }} onMouseEnter={e => e.currentTarget.style.transform='scale(1.02)'} onMouseLeave={e => e.currentTarget.style.transform='scale(1)'}>
                     
                     {pend.foto_encabezado_ref && (
                       <div style={{ position: 'absolute', inset: 0, backgroundColor: '#000' }}>
                         <ImagenConfigurada url={pend.foto_encabezado_ref} tipo="fondo" style={{ width: '100%', height: '100%' }} />
                         <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(90deg, rgba(0,0,0,0.46) 0%, rgba(0,0,0,0.22) 48%, rgba(0,0,0,0.48) 100%)', pointerEvents: 'none' }} />
                         <div style={{ position: 'absolute', inset: 0, boxShadow: 'inset 0 0 44px rgba(0,0,0,0.32)', pointerEvents: 'none' }} />
                       </div>
                     )}
                     
                     <div style={{ position: 'relative', zIndex: 2, padding: '25px', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                          <div>
                            <h3 style={{ margin: '0 0 5px 0', fontSize: '20px', fontWeight: 'bold', textShadow: pend.foto_encabezado_ref ? '0 2px 10px rgba(0,0,0,0.8)' : 'none', color: pend.foto_encabezado_ref ? '#fff' : actual.text }}>{pend.nombre}</h3>
                            <span style={{ fontSize: '12px', opacity: 0.8, fontWeight: 'bold', color: pend.foto_encabezado_ref ? '#e2e8f0' : (materia.color || actual.text), textShadow: pend.foto_encabezado_ref ? '0 1px 5px rgba(0,0,0,0.8)' : 'none' }}>
                                {materia.nombre} • {pend.fecha.split('-').reverse().join('/')}
                            </span>
                          </div>
                          <div style={{ width: '16px', height: '16px', borderRadius: '50%', backgroundColor: materia.color || '#60a5fa', border: `3px solid ${materia.color || '#60a5fa'}`, boxShadow: `0 0 10px ${materia.color || '#60a5fa'}80`, flexShrink: 0 }}></div>
                        </div>
                     </div>
                  </div>
               ))}
               {pendientesActivos.length === 0 && <p style={{ opacity: 0.5, fontStyle: 'italic', fontSize: '14px', gridColumn: '1 / -1' }}>No hay tareas pendientes activas.</p>}
              </div>
              <div style={{ position: 'absolute', left: 0, right: 0, top: 0, height: '24px', background: `linear-gradient(to bottom, ${actual.bg} 0%, rgba(0,0,0,0) 100%)`, pointerEvents: 'none' }} />
              <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: '38px', background: `linear-gradient(to bottom, rgba(0,0,0,0) 0%, ${actual.bg} 100%)`, pointerEvents: 'none' }} />
            </div>
         </section>

         <section>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '22px' }}>
              <h2 onClick={() => setModalCalendarioSesiones(true)} style={{ fontFamily: 'serif', fontSize: '28px', margin: 0, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '10px', color: actual.text, fontWeight: 800 }}>Horario de Sesiones</h2>
              <button onClick={() => setModalSesion(true)} style={{ background: 'none', border: 'none', color: actual.text, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '5px', opacity: 0.6 }}>
                <Plus size={18}/> AÑADIR SESIÓN
              </button>
            </div>

            <div ref={sesionesZonaRef} style={{ position: 'relative', height: alturaColumnasMateria, overflow: 'hidden' }}>
              <div ref={sesionesScrollRef} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(350px, 1fr))', gap: '20px', height: '100%', overflowY: 'hidden', paddingRight: '6px', paddingTop: '0', paddingBottom: '44px', scrollbarWidth: 'none' }}>
               {sesionesVisibles.length > 0 ? sesionesVisibles.map(sesion => (
                  <div key={sesion.id} onClick={() => setSesionSeleccionada(sesion)} style={{ position: 'relative', height: '180px', borderRadius: '20px', overflow: 'hidden', backgroundColor: actual.cardBg, border: `1px solid ${actual.borderColor}`, display: 'flex', flexDirection: 'column', transition: 'transform 0.2s', flexShrink: 0, cursor: 'pointer' }} onMouseEnter={e => e.currentTarget.style.transform='scale(1.02)'} onMouseLeave={e => e.currentTarget.style.transform='scale(1)'}>

                     {sesion.foto_ref && (
                       <>
                         <ImagenPortadaTarjeta url={sesion.foto_ref} />
                         <div style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', background: 'linear-gradient(90deg, rgba(0,0,0,0.56) 0%, rgba(0,0,0,0.32) 50%, rgba(0,0,0,0.56) 100%)', pointerEvents: 'none' }} />
                       </>
                     )}

                     <div style={{ position: 'relative', zIndex: 2, padding: '25px', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '18px' }}>
                          <div>
                            <h3 style={{ margin: '0 0 5px 0', fontSize: '20px', fontWeight: 'bold', textShadow: sesion.foto_ref ? '0 2px 10px rgba(0,0,0,0.8)' : 'none', color: sesion.foto_ref ? '#fff' : actual.text }}>{sesion.nombre}</h3>
                            <span style={{ fontSize: '12px', opacity: 0.85, fontWeight: 'bold', color: sesion.foto_ref ? '#e2e8f0' : (materia.color || actual.text), textShadow: sesion.foto_ref ? '0 1px 5px rgba(0,0,0,0.8)' : 'none' }}>
                                {materia.nombre} • {formatearFecha(sesion.fecha)}
                            </span>
                          </div>
                          <div style={{ width: '16px', height: '16px', borderRadius: '50%', backgroundColor: materia.color || '#60a5fa', border: `3px solid ${materia.color || '#60a5fa'}`, boxShadow: `0 0 10px ${materia.color || '#60a5fa'}80`, flexShrink: 0 }}></div>
                        </div>

                        {sesion.nota && (
                          <p style={{ margin: '8px 0 0 0', fontSize: '13px', lineHeight: '1.35', maxWidth: '90%', opacity: 0.75, color: sesion.foto_ref ? '#fff' : actual.text, textShadow: sesion.foto_ref ? '0 1px 5px rgba(0,0,0,0.8)' : 'none' }}>{sesion.nota}</p>
                        )}

                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', fontWeight: 'bold', color: sesion.foto_ref ? '#fff' : actual.text, opacity: 0.9, textShadow: sesion.foto_ref ? '0 1px 5px rgba(0,0,0,0.8)' : 'none' }}>
                            <Clock size={16} />
                            <span>{formatearHora(sesion.hora_inicio)} - {formatearHora(sesion.hora_fin)}</span>
                            {sesion.estado && <span style={{ marginLeft: 'auto', padding: '5px 8px', borderRadius: '999px', backgroundColor: sesion.estado === 'completada' ? 'rgba(34,197,94,0.2)' : 'rgba(239,68,68,0.2)', color: sesion.foto_ref ? '#fff' : (sesion.estado === 'completada' ? '#22c55e' : '#ef4444'), fontSize: '10px', letterSpacing: '0.5px' }}>{sesion.estado === 'completada' ? 'COMPLETADA' : 'FALTANTE'}</span>}
                          </div>
                     </div>
                  </div>
               )) : (
                 <p style={{ opacity: 0.5, fontStyle: 'italic', fontSize: '14px', gridColumn: '1 / -1', textAlign: 'center', paddingTop: '36px' }}>No hay sesiones configuradas.</p>
               )}
              </div>
              <div style={{ position: 'absolute', left: 0, right: 0, top: 0, height: '24px', background: `linear-gradient(to bottom, ${actual.bg} 0%, rgba(0,0,0,0) 100%)`, pointerEvents: 'none' }} />
              <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: '38px', background: `linear-gradient(to bottom, rgba(0,0,0,0) 0%, ${actual.bg} 100%)`, pointerEvents: 'none' }} />
            </div>
         </section>
      </div>

      <div style={{ padding: '0 2vw 70px 2vw', maxWidth: '1800px', margin: '0 auto', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '60px', alignItems: 'stretch' }}>
        <section style={{ display: 'grid', gridTemplateRows: '1fr 1fr', gap: '28px' }}>
          <div style={{ backgroundColor: actual.cardBg, borderRadius: '24px', padding: '30px', boxShadow: actual.cardShadow, border: `1px solid ${actual.borderColor}`, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '230px' }}>
            <h3 style={{ margin: '0 0 18px 0', fontFamily: 'serif', fontSize: '22px', display: 'flex', alignItems: 'center', gap: '8px', textAlign: 'center', color: actual.text }}>
              <PieChart size={20} opacity={0.7} /> Progreso de {materia.nombre}
            </h3>
            <div style={{ position: 'relative', width: '150px', height: '150px', marginBottom: '14px' }}>
              <svg viewBox="0 0 100 100" style={{ width: '100%', height: '100%', transform: 'rotate(-90deg)' }}>
                <circle cx="50" cy="50" r="45" fill="none" stroke={actual.borderColor} strokeWidth="8" strokeLinecap="round" />
                <circle cx="50" cy="50" r="45" fill="none" strokeWidth="8" strokeLinecap="round" style={{ stroke: colorProgresoMateria, strokeDasharray: 283, strokeDashoffset: offsetMateria, transition: 'stroke-dashoffset 1.5s cubic-bezier(0.4, 0, 0.2, 1), stroke 0.5s ease' }} />
              </svg>
              <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', textAlign: 'center', flexDirection: 'column' }}>
                <span style={{ fontSize: '30px', fontWeight: '900', lineHeight: '1' }}>{progresoMateria}%</span>
                <span style={{ fontSize: '11px', opacity: 0.55, marginTop: '5px', fontWeight: '800' }}>AVANCE</span>
              </div>
            </div>
            <span style={{ fontSize: '13px', opacity: 0.62, fontWeight: '700' }}>{tareasHechasMateria} de {totalTareasMateria} tareas calificadas</span>
          </div>

          <div style={{ backgroundColor: actual.cardBg, borderRadius: '24px', padding: '30px', boxShadow: actual.cardShadow, border: `1px solid ${actual.borderColor}`, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', position: 'relative', minHeight: '230px' }}>
            <h3 style={{ margin: '0 0 16px 0', fontFamily: 'serif', fontSize: '22px', display: 'flex', alignItems: 'center', gap: '8px', textAlign: 'center', color: actual.text }}>
              <Hourglass size={20} opacity={0.7} /> Pendientes de {materia.nombre}
            </h3>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: '12px' }}>
              <span style={{ fontSize: '54px', fontWeight: '900', fontFamily: 'monospace', letterSpacing: '-2px', color: actual.text }}>{pendientesActivos.length}</span>
              <span style={{ fontSize: '16px', fontWeight: '900', opacity: 0.55 }}>PENDIENTES</span>
            </div>
            <div style={{ display: 'flex', gap: '12px', marginTop: '16px', flexWrap: 'wrap', justifyContent: 'center' }}>
              <span style={{ padding: '8px 12px', borderRadius: '999px', backgroundColor: actual.bg, border: `1px solid ${actual.borderColor}`, fontSize: '12px', fontWeight: '800', opacity: 0.78 }}>Total: {totalTareasMateria}</span>
              <span style={{ padding: '8px 12px', borderRadius: '999px', backgroundColor: actual.bg, border: `1px solid ${actual.borderColor}`, fontSize: '12px', fontWeight: '800', opacity: 0.78 }}>Hechas: {tareasHechasMateria}</span>
            </div>
          </div>
        </section>

        <section style={{ minWidth: 0 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '22px' }}>
            <h2 style={{ fontFamily: 'serif', fontSize: '28px', margin: 0, color: actual.text, fontWeight: 800 }}>Galería</h2>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <span style={{ fontSize: '12px', opacity: 0.45, fontWeight: '800', letterSpacing: '1px' }}>{mediosMateria.length} ARCHIVOS</span>
              <input type="file" hidden ref={archivoMateriaInputRef} onChange={subirArchivoMateria} accept="image/*,video/*" />
              <button onClick={() => archivoMateriaInputRef.current?.click()} style={{ background: 'none', border: `1px solid ${actual.borderColor}`, borderRadius: '20px', padding: '8px 14px', cursor: 'pointer', color: actual.text, display: 'flex', alignItems: 'center', gap: '7px', opacity: 0.78, fontSize: '12px', fontWeight: '900' }}><Plus size={15}/> AÑADIR</button>
            </div>
          </div>

          <div style={{ position: 'relative', height: '488px', overflow: 'hidden', borderRadius: '24px', backgroundColor: actual.cardBg, border: `1px solid ${actual.borderColor}`, boxShadow: actual.cardShadow }}>
            <div ref={galeriaMateriaRef} style={{ display: 'flex', gap: '18px', height: '100%', overflowX: 'auto', overflowY: 'hidden', padding: '24px', scrollbarWidth: 'none' }}>
              {mediosMateria.length > 0 ? mediosMateria.map((medio: MedioGaleria) => (
                <div key={medio.id} onDoubleClick={() => abrirMedio && abrirMedio(medio)} onClick={() => abrirMedio && abrirMedio(medio)} style={{ flex: '0 0 auto', width: medio.orientacion === 'horizontal' ? '420px' : '260px', height: '100%', borderRadius: '20px', overflow: 'hidden', backgroundColor: '#000', cursor: 'pointer', border: `1px solid ${actual.borderColor}`, position: 'relative' }}>
                  <button
                    onClick={(e) => { e.stopPropagation(); eliminarMedioMateria(medio); }}
                    style={{ position: 'absolute', top: '12px', right: '12px', width: '38px', height: '38px', borderRadius: '50%', border: 'none', backgroundColor: 'rgba(0,0,0,0.62)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', zIndex: 5, backdropFilter: 'blur(8px)', boxShadow: '0 8px 22px rgba(0,0,0,0.28)' }}
                    title="Eliminar archivo"
                  >
                    <Trash2 size={17} />
                  </button>
                  {medio.formato === 'foto' ? (
                    <img src={medio.archivo} draggable={false} style={{ width: '100%', height: '100%', objectFit: 'cover', filter: 'contrast(1.08) saturate(1.06) brightness(1.02)' }} />
                  ) : (
                    <video src={medio.archivo} muted loop playsInline style={{ width: '100%', height: '100%', objectFit: 'cover', filter: 'contrast(1.08) saturate(1.06) brightness(1.02)' }} />
                  )}
                </div>
              )) : (
                <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', opacity: 0.45, fontStyle: 'italic' }}>Aún no hay archivos en la galería.</div>
              )}
            </div>
            <div style={{ position: 'absolute', top: 0, bottom: 0, left: 0, width: '34px', background: `linear-gradient(to right, ${actual.cardBg} 0%, rgba(0,0,0,0) 100%)`, pointerEvents: 'none' }} />
            <div style={{ position: 'absolute', top: 0, bottom: 0, right: 0, width: '34px', background: `linear-gradient(to left, ${actual.cardBg} 0%, rgba(0,0,0,0) 100%)`, pointerEvents: 'none' }} />
          </div>
        </section>
      </div>

      {/* NUEVA SECCIÓN: TAREAS REALIZADAS (FEED LIMPIO) AJUSTADO A LOS MÁRGENES Y 100% DE ANCHO */}
      <div style={{ padding: '0 2vw 80px 2vw', maxWidth: '1800px', margin: '0 auto' }}>
        <h2 style={{ fontFamily: 'serif', fontSize: '28px', marginBottom: '30px', borderBottom: `2px solid ${actual.borderColor}`, paddingBottom: '10px', color: actual.text, fontWeight: 800 }}>Tareas Realizadas</h2>
        
        <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {pendientesRealizados.length > 0 ? (
            pendientesRealizados.map((pend) => (
              <div key={pend.id} onClick={() => setPendienteSeleccionado(pend)} style={{
                width: '100%',
                backgroundColor: actual.cardBg,
                borderRadius: '16px',
                overflow: 'hidden',
                border: `1px solid ${actual.borderColor}`,
                boxShadow: '0 4px 20px rgba(0,0,0,0.1)',
                cursor: 'pointer',
                transition: 'background-color 0.2s'
              }} onMouseEnter={e => e.currentTarget.style.backgroundColor = 'rgba(156, 163, 175, 0.05)'} onMouseLeave={e => e.currentTarget.style.backgroundColor = actual.cardBg}>

                {/* CABECERA DE LA PUBLICACIÓN */}
                <div style={{ display: 'flex', alignItems: 'center', padding: '16px', gap: '12px' }}>
                  <div style={{ width: '48px', height: '48px', borderRadius: '12px', overflow: 'hidden', flexShrink: 0, backgroundColor: actual.bg, border: `1px solid ${actual.borderColor}` }}>
                     {materia.foto_perfil_ref ? <ImagenConfigurada url={materia.foto_perfil_ref} tipo="perfil" tamañoContenedor={48} style={{ width: '100%', height: '100%' }} /> : <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '20px', fontWeight: 'bold' }}>{materia.nombre.charAt(0)}</div>}
                  </div>
                  <div style={{ flex: 1, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px' }}>
                      <h4 style={{ margin: 0, fontSize: '15px', color: actual.text, fontWeight: '600' }}>{pend.nombre}</h4>
                      <span style={{ fontSize: '13px', opacity: 0.5 }}>@{materia.nombre.replace(/\s+/g, '').toLowerCase()} · {pend.fecha.split('-').reverse().join('/')}</span>
                    </div>
                    {/* CALIFICACIÓN AL EXTREMO */}
                    <div style={{ backgroundColor: 'rgba(16, 185, 129, 0.1)', color: '#10b981', padding: '4px 10px', borderRadius: '12px', fontSize: '12px', fontWeight: 'bold', border: '1px solid rgba(16, 185, 129, 0.2)' }}>
                      Nota: {pend.calificacion_obtenida}
                    </div>
                  </div>
                </div>

                {/* CONTENIDO DE LA PUBLICACIÓN (Texto) */}
                {pend.nota_final && (
                  <div style={{ padding: '0 16px 16px 16px', color: actual.text, fontSize: '15px', lineHeight: '1.5', opacity: 0.9 }}>
                    {pend.nota_final}
                  </div>
                )}

                {/* IMAGEN DE LA PUBLICACIÓN (Si la hay) */}
                {pend.multimedio_final_ref && (
                  <div style={{ padding: '0 16px 16px 16px' }}>
                    <div style={{ width: '100%', maxHeight: '400px', borderRadius: '16px', overflow: 'hidden', border: `1px solid ${actual.borderColor}` }}>
                      {pend.multimedio_final_ref.match(/\.(mp4|webm|ogg)$/i) ? (
                         <video src={pend.multimedio_final_ref} controls style={{ width: '100%', maxHeight: '400px', backgroundColor: '#000', display: 'block' }}/>
                      ) : (
                         <img src={pend.multimedio_final_ref} draggable={false} style={{ width: '100%', maxHeight: '400px', objectFit: 'cover', display: 'block' }}/>
                      )}
                    </div>
                  </div>
                )}

              </div>
            ))
          ) : (
             <div style={{ padding: '40px', textAlign: 'center', opacity: 0.5, fontStyle: 'italic', fontSize: '15px' }}>
               Aún no hay tareas finalizadas en esta materia.
             </div>
          )}
        </div>
      </div>

    </div>
  );
};

// =====================================================================
// COMPONENTE PRINCIPAL (Home)
// =====================================================================
function App() {
  const [materias, setMaterias] = useState<Materia[]>([]); 
  const [medios, setMedios] = useState<MedioGaleria[]>([]); 
  const [todosPendientes, setTodosPendientes] = useState<Pendiente[]>([]);
  const [todasSesiones, setTodasSesiones] = useState<Sesion[]>([]);
  const [cuatrimestres, setCuatrimestres] = useState<Cuatrimestre[]>([]);
  const [cuatrimestreSeleccionado, setCuatrimestreSeleccionado] = useState<Cuatrimestre | null>(null);
  const [nuevoCuatrimestreNombre, setNuevoCuatrimestreNombre] = useState('');

  const [tema, setTema] = useState<'dia' | 'tarde' | 'noche'>('dia'); 
  const [activeId, setActiveId] = useState<string | null>(null); 
  const [mostrarControles, setMostrarControles] = useState<string | null>(null); 
  const [medioExpandido, setMedioExpandido] = useState<MedioGaleria | null>(null); 
  
  const [modalMateriaAbierto, setModalMateriaAbierto] = useState(false); 
  const [materiaSeleccionada, setMateriaSeleccionada] = useState<Materia | null>(null);
  const [materiaEnEdicion, setMateriaEnEdicion] = useState<Materia | null>(null);

  const [pendienteDirecto, setPendienteDirecto] = useState<Pendiente | null>(null);

  const [modalCuatriAbierto, setModalCuatriAbierto] = useState(false);
  const [modalCalendarioHome, setModalCalendarioHome] = useState(false);
  const [sesionSeleccionadaHome, setSesionSeleccionadaHome] = useState<Sesion | null>(null);
  const [inicioCuatri, setInicioCuatri] = useState(() => localStorage.getItem('inicioCuatri') || '2026-01-01');
  const [finCuatri, setFinCuatri] = useState(() => localStorage.getItem('finCuatri') || '2026-08-15');

  const archivoInputRef = useRef<HTMLInputElement>(null); const galeriaRef = useRef<HTMLDivElement>(null);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 8 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));

  useEffect(() => { const galeria = galeriaRef.current; if (!galeria) return; const handleWheel = (e: WheelEvent) => { if (e.deltaY !== 0) { e.preventDefault(); galeria.scrollLeft += e.deltaY; } }; galeria.addEventListener('wheel', handleWheel, { passive: false }); return () => galeria.removeEventListener('wheel', handleWheel); }, [materiaSeleccionada]);

  useEffect(() => { obtenerCuatrimestres(); }, []);
  useEffect(() => { obtenerDatos(); }, [cuatrimestreSeleccionado?.id]);

  async function obtenerCuatrimestres() {
    const { data, error } = await supabase.from('cuatrimestres').select('*').order('created_at', { ascending: true });
    if (error) {
      console.error('Error al cargar cuatrimestres:', error.message);
      return;
    }

    const lista = (data || []) as Cuatrimestre[];
    setCuatrimestres(lista);
    const idGuardado = localStorage.getItem('cuatrimestreSeleccionadoId');
    const seleccionado = lista.find(c => c.id === idGuardado) || lista[0] || null;
    setCuatrimestreSeleccionado(seleccionado);
    if (seleccionado) localStorage.setItem('cuatrimestreSeleccionadoId', seleccionado.id);
  }

  const seleccionarCuatrimestre = (cuatri: Cuatrimestre) => {
    setMateriaSeleccionada(null);
    setPendienteDirecto(null);
    setCuatrimestreSeleccionado(cuatri);
    localStorage.setItem('cuatrimestreSeleccionadoId', cuatri.id);
  };

  const crearCuatrimestre = async () => {
    const nombre = nuevoCuatrimestreNombre.trim() || `Cuatrimestre ${cuatrimestres.length + 1}`;
    const { data, error } = await supabase.from('cuatrimestres').insert([{ nombre, created_at: new Date().toISOString() }]).select().single();
    if (error) {
      alert('No se pudo crear el cuatrimestre: ' + error.message);
      return;
    }
    const nuevo = data as Cuatrimestre;
    setCuatrimestres(prev => [...prev, nuevo]);
    setNuevoCuatrimestreNombre('');
    seleccionarCuatrimestre(nuevo);
  };

  const pedirCuatrimestrePrimero = () => {
    alert('Primero crea o selecciona un cuatrimestre para guardar esta información en su propio espacio.');
  };

  async function obtenerDatos() { 
    if (!cuatrimestreSeleccionado) {
      setMaterias([]);
      setMedios([]);
      setTodosPendientes([]);
      setTodasSesiones([]);
      return;
    }

    const { data: dataMaterias } = await supabase.from('materias').select('*').eq('cuatrimestre_id', cuatrimestreSeleccionado.id); 
    const materiasActuales = (dataMaterias || []) as Materia[];
    setMaterias(materiasActuales); 
    
    const { data: dataMedios } = await supabase.from('galerias').select('*').eq('cuatrimestre_id', cuatrimestreSeleccionado.id).order('posicion', { ascending: true }); 
    setMedios((dataMedios || []) as MedioGaleria[]); 

    const idsMaterias = materiasActuales.map(m => m.id);
    if (idsMaterias.length === 0) {
      setTodosPendientes([]);
      setTodasSesiones([]);
      return;
    }

    const { data: dataPendientes } = await supabase.from('pendientes').select('*').in('materia_id', idsMaterias);
    if (dataPendientes) setTodosPendientes(dataPendientes as Pendiente[]);

    const { data: dataSesiones } = await supabase.from('sesiones').select('*').in('materia_id', idsMaterias).order('fecha', { ascending: true }).order('hora_inicio', { ascending: true });
    if (dataSesiones) setTodasSesiones(dataSesiones as Sesion[]);
  }

  const guardarMateria = async ({ id, nombre, color, perfil, previewPerfilBase, configPerfil, encabezado, previewFondoBase, configFondo }: any) => { 
    if (!id && !cuatrimestreSeleccionado) {
      pedirCuatrimestrePrimero();
      return;
    }

    let urlPerfil = previewPerfilBase; let urlFondo = previewFondoBase; 
    if (perfil) { const name = `perfil-${Date.now()}-${perfil.name}`; await supabase.storage.from('galeria_muiltimedia').upload(name, perfil); urlPerfil = supabase.storage.from('galeria_muiltimedia').getPublicUrl(name).data.publicUrl; } 
    if (encabezado) { const name = `header-${Date.now()}-${encabezado.name}`; await supabase.storage.from('galeria_muiltimedia').upload(name, encabezado); urlFondo = supabase.storage.from('galeria_muiltimedia').getPublicUrl(name).data.publicUrl; } 

    const finalUrlPerfil = urlPerfil ? `${urlPerfil.split('?')[0]}?x=${configPerfil.x}&y=${configPerfil.y}&z=${configPerfil.z}` : '';
    const finalUrlFondo = urlFondo ? `${urlFondo.split('?')[0]}?x=${configFondo.x}&y=${configFondo.y}&z=${configFondo.z}` : '';

    if (id) { 
      const { data, error } = await supabase.from('materias').update({ nombre, foto_perfil_ref: finalUrlPerfil, foto_encabezado_ref: finalUrlFondo, color }).eq('id', id).select(); 
      if (!error && data) { obtenerDatos(); if (materiaSeleccionada && materiaSeleccionada.id === id) setMateriaSeleccionada(data[0] as Materia); } else alert("Error: " + error?.message); 
    } else { 
      const { error } = await supabase.from('materias').insert([{ nombre, foto_perfil_ref: finalUrlPerfil, foto_encabezado_ref: finalUrlFondo, color, cuatrimestre_id: cuatrimestreSeleccionado?.id || null }]); 
      if (!error) obtenerDatos(); else alert("Error: " + error.message); 
    } 
  };
  
  const eliminarMateria = async (id: string) => {
    const { error } = await supabase.from('materias').delete().eq('id', id);
    if (!error) { setModalMateriaAbierto(false); setMateriaSeleccionada(null); obtenerDatos(); } else alert("Error al eliminar: " + error.message);
  };

  const handleDragEnd = async (event: any) => { 
    const { active, over } = event; 
    if (over && over.id === 'trash-bin') { 
      if (medios.some(m => m.id === active.id)) eliminarMedio(active.id); 
      setActiveId(null); return; 
    } 
    setActiveId(null); 
    if (!over) return; 
    if (active.id !== over.id) { 
      if (medios.some(m => m.id === active.id)) {
        setMedios((items) => { 
          const oldIndex = items.findIndex((i) => i.id === active.id); 
          const newIndex = items.findIndex((i) => i.id === over.id); 
          const nuevos = arrayMove(items, oldIndex, newIndex); 
          nuevos.forEach((m, i) => supabase.from('galerias').update({ posicion: i }).eq('id', m.id)); 
          return nuevos; 
        }); 
      } else {
        setTodosPendientes((items) => {
          const oldIndex = items.findIndex((i) => i.id === active.id); 
          const newIndex = items.findIndex((i) => i.id === over.id); 
          return arrayMove(items, oldIndex, newIndex); 
        });
      }
    } 
  };

  const eliminarMedio = async (id: string) => { const medio = medios.find(m => m.id === id); if (!medio) return; await supabase.storage.from('galeria_muiltimedia').remove([medio.archivo.split('/').pop()!]); await supabase.from('galerias').delete().eq('id', id); obtenerDatos(); };
  const subirArchivoLocal = async (e: any) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!cuatrimestreSeleccionado) {
      e.target.value = '';
      pedirCuatrimestrePrimero();
      return;
    }
    const orientacion = await detectarOrientacionArchivo(file);
    const name = `${Date.now()}-${file.name}`;
    await supabase.storage.from('galeria_muiltimedia').upload(name, file);
    await supabase.from('galerias').insert([{ archivo: supabase.storage.from('galeria_muiltimedia').getPublicUrl(name).data.publicUrl, formato: file.type.startsWith('video') ? 'video' : 'foto', orientacion, posicion: medios.length, cuatrimestre_id: cuatrimestreSeleccionado?.id || null }]);
    e.target.value = '';
    obtenerDatos();
  };

  const esDeEstaSemana = (fechaStr: string) => {
    if (!fechaStr) return false;
    const [yyyy, mm, dd] = fechaStr.split('-');
    if (!yyyy || !mm || !dd) return false;
    const fechaPendiente = new Date(Number(yyyy), Number(mm) - 1, Number(dd));
    const hoy = new Date();
    hoy.setHours(0, 0, 0, 0);
    const diaSemana = hoy.getDay() === 0 ? 6 : hoy.getDay() - 1; 
    const lunes = new Date(hoy);
    lunes.setDate(hoy.getDate() - diaSemana);
    const domingo = new Date(lunes);
    domingo.setDate(lunes.getDate() + 6);
    domingo.setHours(23, 59, 59, 999);
    return fechaPendiente >= lunes && fechaPendiente <= domingo;
  };

  const pendientesDeEstaSemana = todosPendientes.filter(p => esDeEstaSemana(p.fecha) && p.calificacion_obtenida === null); 

  const obtenerFechaLocal = () => {
    const hoy = new Date();
    const yyyy = hoy.getFullYear();
    const mm = String(hoy.getMonth() + 1).padStart(2, '0');
    const dd = String(hoy.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  };

  const formatearHoraHome = (hora: string) => {
    if (!hora) return '';
    return hora.slice(0, 5);
  };

  const fechaHoyLocal = obtenerFechaLocal();
  const sesionesDeHoy = todasSesiones
    .filter(s => s.fecha === fechaHoyLocal && !s.estado)
    .sort((a, b) => (a.hora_inicio || '').localeCompare(b.hora_inicio || ''));

  const colores = { dia: { bg: '#f8f9fa', text: '#111', cardBg: '#ffffff', cardShadow: '0 8px 30px rgba(0,0,0,0.06)', borderColor: '#eaeaea' }, tarde: { bg: '#1a1a1a', text: '#e0e0e0', cardBg: '#222222', cardShadow: '0 8px 30px rgba(0,0,0,0.25)', borderColor: '#333' }, noche: { bg: '#000000', text: '#ffffff', cardBg: '#0a0a0a', cardShadow: '0 8px 30px rgba(255,255,255,0.03)', borderColor: '#222' } };
  const actual = colores[tema];

  const totalTareas = todosPendientes.length;
  const tareasCalificadas = todosPendientes.filter(p => p.calificacion_obtenida !== null).length;
  const porcentaje = totalTareas === 0 ? 0 : Math.round((tareasCalificadas / totalTareas) * 100);
  
  let colorCirculo = '#ff4757'; 
  if (porcentaje > 25 && porcentaje <= 50) colorCirculo = '#ffa502'; 
  if (porcentaje > 50 && porcentaje <= 75) colorCirculo = '#1e90ff'; 
  if (porcentaje > 75) colorCirculo = '#2ed573'; 

  let calificacionPromedio = 0;
  if (tareasCalificadas > 0) {
    const sumaCalif = todosPendientes.reduce((acc, curr) => acc + (curr.calificacion_obtenida || 0), 0);
    calificacionPromedio = parseFloat((sumaCalif / tareasCalificadas).toFixed(1));
  }
  const offsetCirculo = 283 - (porcentaje / 100) * 283; 
  const diffTime = new Date(`${finCuatri}T23:59:59`).getTime() - new Date().getTime();
  const diasRestantes = diffTime > 0 ? Math.ceil(diffTime / (1000 * 60 * 60 * 24)) : 0;

  const handleSelectPendienteGlobal = (pend: Pendiente) => {
    const matAsociada = materias.find(m => m.id === pend.materia_id) || null;
    setPendienteDirecto(pend);
    setMateriaSeleccionada(matAsociada);
    setMateriaEnEdicion(null);
    setModalMateriaAbierto(false);
  };

  const limpiarSeleccionDirecta = () => {
    setPendienteDirecto(null);
  };

  if (materiaSeleccionada) { 
    return (
      <>
        {medioExpandido && <Lightbox medio={medioExpandido} onCLose={() => setMedioExpandido(null)} />}
        <ModalConfigurarMateria abierto={modalMateriaAbierto} alCerrar={() => setModalMateriaAbierto(false)} alGuardar={guardarMateria} alEliminar={eliminarMateria} actual={actual} materiaExistente={materiaEnEdicion} />
        <VistaMateriaDetalle 
           materia={materiaSeleccionada} 
           volver={() => { setMateriaSeleccionada(null); obtenerDatos(); }} 
           actual={actual} 
           tema={tema} 
           setTema={setTema} 
           abrirConfig={() => { setMateriaEnEdicion(materiaSeleccionada); setModalMateriaAbierto(true); }} 
           pendienteInicial={pendienteDirecto} 
           limpiarPendienteInicial={limpiarSeleccionDirecta}
           medios={medios}
           abrirMedio={setMedioExpandido}
        />
      </>
    ); 
  }

  return (
    <div style={{ minHeight: '100vh', backgroundColor: actual.bg, color: actual.text, transition: 'all 0.6s ease' }}>
      {medioExpandido && <Lightbox medio={medioExpandido} onCLose={() => setMedioExpandido(null)} />}
      
      <ModalConfigurarMateria abierto={modalMateriaAbierto} alCerrar={() => setModalMateriaAbierto(false)} alGuardar={guardarMateria} alEliminar={eliminarMateria} actual={actual} materiaExistente={materiaEnEdicion} />
      <ModalConfigCuatrimestre abierto={modalCuatriAbierto} alCerrar={() => setModalCuatriAbierto(false)} inicio={inicioCuatri} setInicio={setInicioCuatri} fin={finCuatri} setFin={setFinCuatri} actual={actual} />
      <ModalCalendarioSesiones abierto={modalCalendarioHome} alCerrar={() => setModalCalendarioHome(false)} sesiones={todasSesiones} materias={materias} actual={actual} titulo="Calendario de Sesiones" onSeleccionarSesion={setSesionSeleccionadaHome} />
      <ModalDetalleSesion
        sesion={sesionSeleccionadaHome}
        materia={materias.find(m => m.id === sesionSeleccionadaHome?.materia_id)}
        materias={materias}
        actual={actual}
        alCerrar={() => setSesionSeleccionadaHome(null)}
        alActualizar={(actualizada: Sesion) => {
          setTodasSesiones(prev => prev.map(s => s.id === actualizada.id ? actualizada : s).sort((a, b) => `${a.fecha || ''} ${a.hora_inicio || ''}`.localeCompare(`${b.fecha || ''} ${b.hora_inicio || ''}`)));
          setSesionSeleccionadaHome(actualizada);
          obtenerDatos();
        }}
        alEliminar={(id: string) => {
          setTodasSesiones(prev => prev.filter(s => s.id !== id));
          setSesionSeleccionadaHome(null);
          obtenerDatos();
        }}
      />

      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragStart={e => setActiveId(e.active.id as string)} onDragEnd={handleDragEnd}>
        <header style={{ display: 'flex', justifyContent: 'space-between', padding: '30px 2vw', borderBottom: `1px solid ${actual.borderColor}` }}>
          <h1 style={{ margin: '0', fontSize: '26px', fontFamily: 'serif', color: actual.text, fontWeight: 800 }}>Study.</h1>
          <button onClick={() => setTema(tema === 'dia' ? 'tarde' : tema === 'tarde' ? 'noche' : 'dia')} style={{ background: 'none', border: `1px solid ${actual.borderColor}`, borderRadius: '20px', padding: '6px 14px', color: actual.text, cursor: 'pointer' }}>{tema === 'dia' ? <Sun size={14}/> : tema === 'tarde' ? <Sunset size={14}/> : <Moon size={14}/>}</button>
        </header>
        
        <main style={{ padding: '40px 2vw', maxWidth: '1800px', margin: '0 auto' }}>
          
          <section style={{ marginTop: '0px', display: 'grid', gridTemplateColumns: '1.5fr 1fr', gap: '30px', alignItems: 'stretch' }}>
            <div style={{ backgroundColor: actual.cardBg, borderRadius: '24px', boxShadow: actual.cardShadow, border: `1px solid ${actual.borderColor}`, overflow: 'hidden', position: 'relative', alignSelf: 'stretch', minHeight: 0 }}>
               <h2 onClick={() => setModalCalendarioHome(true)} style={{ position: 'absolute', top: '8px', left: '30px', right: '30px', fontFamily: 'serif', fontSize: '26px', margin: 0, display: 'flex', alignItems: 'center', gap: '10px', zIndex: 5, cursor: 'pointer', color: actual.text, fontWeight: 800 }}><Calendar size={24} opacity={0.7} /> Horario de Hoy</h2>
               <div style={{ position: 'absolute', top: '54px', left: '30px', right: '30px', bottom: '14px', overflow: 'hidden' }}>
               <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(350px, 1fr))', gap: '20px', height: '100%', overflowY: 'auto', paddingRight: '6px', paddingTop: '0', paddingBottom: '36px', scrollbarWidth: 'none' }}>
                  {sesionesDeHoy.length > 0 ? sesionesDeHoy.map((sesion) => {
                    const materiaSesion = materias.find(m => m.id === sesion.materia_id);
                    const colorSesion = materiaSesion?.color || '#60a5fa';
                    const nombreMateria = materiaSesion?.nombre || 'Materia';

                    return (
                      <div key={sesion.id} onClick={() => setSesionSeleccionadaHome(sesion)} style={{ position: 'relative', height: '180px', borderRadius: '20px', overflow: 'hidden', backgroundColor: actual.bg, border: `1px solid ${actual.borderColor}`, display: 'flex', flexDirection: 'column', flexShrink: 0, cursor: 'pointer' }}>
                        {sesion.foto_ref && (
                          <>
                            <ImagenPortadaTarjeta url={sesion.foto_ref} />
                            <div style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', background: 'linear-gradient(90deg, rgba(0,0,0,0.56) 0%, rgba(0,0,0,0.32) 50%, rgba(0,0,0,0.56) 100%)', pointerEvents: 'none' }} />
                          </>
                        )}

                        <div style={{ position: 'relative', zIndex: 2, padding: '25px', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '16px' }}>
                            <div>
                              <h3 style={{ margin: '0 0 5px 0', fontSize: '20px', fontWeight: 'bold', textShadow: sesion.foto_ref ? '0 2px 10px rgba(0,0,0,0.8)' : 'none', color: sesion.foto_ref ? '#fff' : actual.text }}>{sesion.nombre}</h3>
                              <span style={{ fontSize: '12px', opacity: 0.85, fontWeight: 'bold', color: sesion.foto_ref ? '#e2e8f0' : colorSesion, textShadow: sesion.foto_ref ? '0 1px 5px rgba(0,0,0,0.8)' : 'none' }}>
                                {nombreMateria} • {sesion.fecha.split('-').reverse().join('/')}
                              </span>
                            </div>
                            <div style={{ width: '16px', height: '16px', borderRadius: '50%', backgroundColor: colorSesion, border: `3px solid ${colorSesion}`, boxShadow: `0 0 10px ${colorSesion}80`, flexShrink: 0 }}></div>
                          </div>

                          {sesion.nota && (
                            <p style={{ margin: '8px 0 0 0', fontSize: '13px', lineHeight: '1.35', maxWidth: '90%', opacity: 0.75, color: sesion.foto_ref ? '#fff' : actual.text, textShadow: sesion.foto_ref ? '0 1px 5px rgba(0,0,0,0.8)' : 'none' }}>{sesion.nota}</p>
                          )}

                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', fontWeight: 'bold', color: sesion.foto_ref ? '#fff' : actual.text, opacity: 0.9, textShadow: sesion.foto_ref ? '0 1px 5px rgba(0,0,0,0.8)' : 'none' }}>
                            <Clock size={16} />
                            <span>{formatearHoraHome(sesion.hora_inicio)} - {formatearHoraHome(sesion.hora_fin)}</span>
                            {sesion.estado && <span style={{ marginLeft: 'auto', padding: '5px 8px', borderRadius: '999px', backgroundColor: sesion.estado === 'completada' ? 'rgba(34,197,94,0.2)' : 'rgba(239,68,68,0.2)', color: sesion.foto_ref ? '#fff' : (sesion.estado === 'completada' ? '#22c55e' : '#ef4444'), fontSize: '10px', letterSpacing: '0.5px' }}>{sesion.estado === 'completada' ? 'COMPLETADA' : 'FALTANTE'}</span>}
                          </div>
                        </div>
                      </div>
                    );
                  }) : (
                    <div style={{ height: '250px', display: 'flex', alignItems: 'center', justifyContent: 'center', textAlign: 'center', opacity: 0.5, fontStyle: 'italic', fontSize: '15px' }}>
                      No hay sesiones programadas para hoy.
                    </div>
                  )}
               </div>
               <div style={{ position: 'absolute', left: 0, right: 0, top: 0, height: '24px', background: `linear-gradient(to bottom, ${actual.cardBg} 0%, rgba(0,0,0,0) 100%)`, pointerEvents: 'none' }} />
               <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: '36px', background: `linear-gradient(to bottom, rgba(0,0,0,0) 0%, ${actual.cardBg} 100%)`, pointerEvents: 'none' }} />
               </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '30px' }}>
               <div style={{ backgroundColor: actual.cardBg, borderRadius: '24px', padding: '30px', boxShadow: actual.cardShadow, border: `1px solid ${actual.borderColor}`, display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                  <h3 style={{ margin: '0 0 20px 0', fontFamily: 'serif', fontSize: '20px', display: 'flex', alignItems: 'center', gap: '8px' }}><PieChart size={20} opacity={0.7} /> Progreso del Cuatrimestre</h3>
                  <div style={{ position: 'relative', width: '160px', height: '160px', marginBottom: '15px' }}>
                     <svg viewBox="0 0 100 100" style={{ width: '100%', height: '100%', transform: 'rotate(-90deg)' }}>
                        <circle cx="50" cy="50" r="45" fill="none" stroke={actual.borderColor} strokeWidth="8" strokeLinecap="round" />
                        <circle cx="50" cy="50" r="45" fill="none" strokeWidth="8" strokeLinecap="round" style={{ stroke: colorCirculo, strokeDasharray: 283, strokeDashoffset: offsetCirculo, transition: 'stroke-dashoffset 1.5s cubic-bezier(0.4, 0, 0.2, 1), stroke 0.5s ease' }} />
                     </svg>
                     <div style={{ position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)', textAlign: 'center', display: 'flex', flexDirection: 'column' }}>
                        <span style={{ fontSize: '28px', fontWeight: '900', lineHeight: '1' }}>{porcentaje}%</span>
                        {porcentaje === 100 ? <span style={{ fontSize: '11px', color: colorCirculo, fontWeight: 'bold', marginTop: '4px' }}>PROM: {calificacionPromedio}</span> : <span style={{ fontSize: '11px', opacity: 0.6, marginTop: '2px' }}>AVANCE</span>}
                     </div>
                  </div>
                  <span style={{ fontSize: '13px', opacity: 0.6, fontWeight: '500' }}>{tareasCalificadas} de {totalTareas} Tareas Calificadas</span>
               </div>

               <div style={{ backgroundColor: actual.cardBg, borderRadius: '24px', padding: '30px', boxShadow: actual.cardShadow, border: `1px solid ${actual.borderColor}`, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', position: 'relative' }}>
                  <button onClick={() => setModalCuatriAbierto(true)} style={{ position: 'absolute', top: '15px', right: '15px', background: 'none', border: 'none', color: actual.text, opacity: 0.5, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', transition: 'opacity 0.2s' }} onMouseEnter={e => e.currentTarget.style.opacity = '1'} onMouseLeave={e => e.currentTarget.style.opacity = '0.5'}>
                    <Edit3 size={16} />
                  </button>
                  <h3 style={{ margin: '0 0 15px 0', fontFamily: 'serif', fontSize: '20px', display: 'flex', alignItems: 'center', gap: '8px' }}><Hourglass size={20} opacity={0.7} /> Cierre de Cuatrimestre</h3>
                  <div style={{ display: 'flex', alignItems: 'baseline', gap: '10px' }}><span style={{ fontSize: '50px', fontWeight: '900', fontFamily: 'monospace', letterSpacing: '-2px', color: actual.text }}>{diasRestantes}</span><span style={{ fontSize: '16px', fontWeight: 'bold', opacity: 0.5, marginBottom: '10px' }}>DÍAS</span></div>
                  <span style={{ fontSize: '12px', opacity: 0.4, marginTop: '10px' }}>Del {inicioCuatri.split('-').reverse().join('/')} al {finCuatri.split('-').reverse().join('/')}</span>
               </div>
            </div>
          </section>

          <section style={{ marginTop: '80px', marginBottom: '80px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '30px' }}>
              <h2 style={{ fontFamily: 'serif', fontSize: '28px', margin: 0, color: actual.text, fontWeight: 800 }}>Pendientes (Activos esta semana)</h2>
            </div>

            <SortableContext items={pendientesDeEstaSemana.map(p => p.id)} strategy={rectSortingStrategy}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(350px, 1fr))', gap: '25px' }}>
                {pendientesDeEstaSemana.length > 0 ? (
                  pendientesDeEstaSemana.map(pend => (
                    <SortablePendienteGlobal 
                      key={pend.id} 
                      pendiente={pend} 
                      materias={materias} 
                      actual={actual} 
                      isDragging={activeId === pend.id}
                      onSelect={handleSelectPendienteGlobal}
                    />
                  ))
                ) : (
                   <div style={{ gridColumn: '1 / -1', opacity: 0.5, fontStyle: 'italic', fontSize: '14px' }}>
                     No tienes tareas pendientes activas para esta semana. ¡Excelente trabajo!
                   </div>
                )}
              </div>
            </SortableContext>
          </section>

          <section style={{ marginTop: '80px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '40px' }}>
              <h2 style={{ fontSize: '32px', fontFamily: 'serif', margin: 0, color: actual.text, fontWeight: 800 }}>Materias</h2>
              <button onClick={() => { if (!cuatrimestreSeleccionado) { pedirCuatrimestrePrimero(); return; } setMateriaEnEdicion(null); setModalMateriaAbierto(true); }} style={{ backgroundColor: actual.text, color: actual.bg, border: 'none', borderRadius: '50%', width: '40px', height: '40px', display: 'flex', justifyContent: 'center', alignItems: 'center', cursor: 'pointer', boxShadow: '0 4px 15px rgba(0,0,0,0.2)', transition: 'transform 0.2s' }}><Plus size={20} /></button>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(350px, 1fr))', gap: '25px' }}>
              {materias.map((materia) => (
                <div key={materia.id} onClick={() => setMateriaSeleccionada(materia)} style={{ height: '180px', borderRadius: '20px', backgroundColor: actual.cardBg, boxShadow: '0 16px 42px rgba(0,0,0,0.10)', position: 'relative', overflow: 'hidden', border: `1px solid ${actual.borderColor}`, transition: 'transform 0.3s ease, box-shadow 0.3s ease', cursor: 'pointer' }} onMouseEnter={e => { e.currentTarget.style.transform = 'translateY(-5px)'; e.currentTarget.style.boxShadow = '0 24px 58px rgba(0,0,0,0.16)'; }} onMouseLeave={e => { e.currentTarget.style.transform = 'translateY(0)'; e.currentTarget.style.boxShadow = '0 16px 42px rgba(0,0,0,0.10)'; }}>
                  {materia.foto_encabezado_ref && ( <div style={{ position: 'absolute', inset: 0, backgroundColor: '#000' }}><ImagenConfigurada url={materia.foto_encabezado_ref} tipo="fondoMateria" style={{ width: '100%', height: '100%' }} /><div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(90deg, rgba(0,0,0,0.42) 0%, rgba(0,0,0,0.16) 50%, rgba(0,0,0,0.44) 100%)', pointerEvents: 'none' }} /><div style={{ position: 'absolute', inset: 0, boxShadow: 'inset 0 0 42px rgba(0,0,0,0.30)', pointerEvents: 'none' }} /></div> )}
                  <div style={{ position: 'relative', zIndex: 2, padding: '25px', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '15px' }}>
                        <div style={{ width: '60px', height: '60px', borderRadius: '18px', overflow: 'hidden', border: 'none', backgroundColor: '#000', boxShadow: '0 10px 24px rgba(0,0,0,0.32)', flexShrink: 0 }}>
                          {materia.foto_perfil_ref ? <ImagenConfigurada url={materia.foto_perfil_ref} tipo="perfil" tamañoContenedor={60} style={{ width: '100%', height: '100%' }} /> : <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '20px' }}>{materia.nombre.charAt(0)}</div>}
                        </div>
                        <div><h3 style={{ margin: 0, fontSize: '20px', fontWeight: '600', letterSpacing: '-0.5px', textShadow: materia.foto_encabezado_ref ? '0 2px 10px rgba(0,0,0,0.8)' : 'none', color: materia.foto_encabezado_ref ? '#fff' : actual.text }}>{materia.nombre}</h3><span style={{ fontSize: '12px', opacity: 0.8, letterSpacing: '1px', textShadow: materia.foto_encabezado_ref ? '0 1px 5px rgba(0,0,0,0.8)' : 'none', color: materia.foto_encabezado_ref ? '#e2e8f0' : actual.text }}>{cuatrimestreSeleccionado?.nombre || 'SIN CUATRIMESTRE'}</span></div>
                      </div>
                      <div style={{ width: '12px', height: '12px', borderRadius: '50%', backgroundColor: materia.color || '#4ade80', boxShadow: `0 0 10px ${materia.color || '#4ade80'}80`, flexShrink: 0 }}></div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section style={{ marginTop: '80px', marginBottom: '60px', position: 'relative' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '15px', position: 'relative', minHeight: '50px' }}>
                <div style={{ display: 'flex', gap: '15px', alignItems: 'center' }}>
                    <input type="file" hidden ref={archivoInputRef} onChange={subirArchivoLocal} />
                    <button onClick={() => cuatrimestreSeleccionado ? archivoInputRef.current?.click() : pedirCuatrimestrePrimero()} style={{ background: 'none', border: `1px solid ${actual.borderColor}`, borderRadius: '20px', padding: '8px 15px', cursor: 'pointer', color: actual.text, display: 'flex', alignItems: 'center', gap: '8px', opacity: 0.8, fontSize: '13px', fontWeight: 'bold' }}><Plus size={16}/> AÑADIR MEDIA</button>
                </div>
                <TrashZone activeId={activeId} actual={actual} />
            </div>
            <SortableContext items={medios.map(m => m.id)} strategy={horizontalListSortingStrategy}>
              <div ref={galeriaRef} style={{ display: 'flex', gap: '20px', overflowX: 'auto', paddingBottom: '20px', scrollbarWidth: 'none', marginTop: '0' }}>
                  {medios.map(m => <SortableMedioCard key={m.id} medio={m} actual={actual} mostrarControles={mostrarControles} setMostrarControles={setMostrarControles} onDoubleClick={setMedioExpandido} isDragging={m.id === activeId} />)}
              </div>
            </SortableContext>
          </section>

          <section style={{ marginTop: '10px', marginBottom: '90px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: '24px', marginBottom: '26px', flexWrap: 'wrap' }}>
              <div>
                <h2 style={{ fontFamily: 'serif', fontSize: '32px', margin: 0, color: actual.text, fontWeight: 900 }}>Cuatrimestres</h2>
                <p style={{ margin: '8px 0 0 0', color: actual.text, opacity: 0.58, fontSize: '14px', maxWidth: '520px' }}>
                  Selecciona un cuatrimestre para que sus materias, galería, sesiones y pendientes se guarden en ese espacio. Al crear otro, empieza limpio desde cero.
                </p>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', backgroundColor: actual.cardBg, border: `1px solid ${actual.borderColor}`, borderRadius: '22px', padding: '8px', boxShadow: actual.cardShadow }}>
                <input
                  value={nuevoCuatrimestreNombre}
                  onChange={(e) => setNuevoCuatrimestreNombre(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') crearCuatrimestre(); }}
                  placeholder="Ej. Cuatrimestre 3"
                  style={{ width: '220px', background: 'transparent', border: 'none', outline: 'none', color: actual.text, padding: '10px 12px', fontSize: '14px', fontWeight: 700 }}
                />
                <button
                  onClick={crearCuatrimestre}
                  style={{ backgroundColor: actual.text, color: actual.bg, border: 'none', borderRadius: '16px', padding: '11px 16px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', fontWeight: 900, letterSpacing: '0.8px', boxShadow: '0 10px 24px rgba(0,0,0,0.18)' }}
                >
                  <Plus size={16} /> CREAR
                </button>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: '18px' }}>
              {cuatrimestres.length > 0 ? cuatrimestres.map((cuatri) => {
                const activo = cuatrimestreSeleccionado?.id === cuatri.id;
                return (
                  <button
                    key={cuatri.id}
                    onClick={() => seleccionarCuatrimestre(cuatri)}
                    style={{
                      textAlign: 'left',
                      minHeight: '150px',
                      padding: '22px',
                      borderRadius: '24px',
                      border: activo ? `2px solid ${actual.text}` : `1px solid ${actual.borderColor}`,
                      backgroundColor: activo ? actual.text : actual.cardBg,
                      color: activo ? actual.bg : actual.text,
                      boxShadow: activo ? '0 22px 55px rgba(0,0,0,0.22)' : actual.cardShadow,
                      cursor: 'pointer',
                      transition: 'transform 0.25s ease, box-shadow 0.25s ease, background-color 0.25s ease',
                      position: 'relative',
                      overflow: 'hidden'
                    }}
                    onMouseEnter={(e) => { e.currentTarget.style.transform = 'translateY(-4px)'; }}
                    onMouseLeave={(e) => { e.currentTarget.style.transform = 'translateY(0)'; }}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '7px', fontSize: '10px', fontWeight: 900, letterSpacing: '1.2px', opacity: activo ? 0.92 : 0.55, marginBottom: '20px' }}>
                      {activo && <CheckCircle size={13} />} {activo ? 'ACTIVO' : 'SELECCIONAR'}
                    </span>
                    <h3 style={{ margin: 0, fontFamily: 'serif', fontSize: '25px', fontWeight: 900, lineHeight: 1.05 }}>{cuatri.nombre}</h3>
                    <p style={{ margin: '14px 0 0 0', fontSize: '13px', lineHeight: 1.45, opacity: activo ? 0.78 : 0.55 }}>
                      {activo ? 'Todo lo nuevo se guardará aquí.' : 'Abrir este espacio de trabajo.'}
                    </p>
                  </button>
                );
              }) : (
                <div style={{ gridColumn: '1 / -1', backgroundColor: actual.cardBg, border: `1px dashed ${actual.borderColor}`, borderRadius: '24px', padding: '30px', color: actual.text, opacity: 0.65, textAlign: 'center', fontSize: '14px' }}>
                  Aún no hay cuatrimestres. Crea el primero para empezar a guardar tus materias y sesiones.
                </div>
              )}
            </div>
          </section>

        </main>
      </DndContext>
    </div>
  );
}

const styleTag = document.createElement("style");
styleTag.innerHTML = `
  /* RESET TOTAL */
  body, html, #root { margin: 0 !important; padding: 0 !important; width: 100% !important; max-width: 100% !important; min-height: 100vh !important; overflow-x: hidden; }
  * { box-sizing: border-box; transition: background-color 0.4s ease, color 0.4s ease, border-color 0.4s ease; }
  @keyframes fadeIn { from { opacity: 0; transform: scale(0.98); } to { opacity: 1; transform: scale(1); } }
  @keyframes calendarFade { from { opacity: 0; } to { opacity: 1; } }
  @keyframes calendarPop { from { opacity: 0; transform: translateY(18px) scale(0.96); } to { opacity: 1; transform: translateY(0) scale(1); } }
  @keyframes pulse { 0% { transform: scale(1); opacity: 1; } 50% { transform: scale(1.1); opacity: 0.7; } 100% { transform: scale(1); opacity: 1; } }
  ::-webkit-scrollbar { display: none; }
`;
document.head.appendChild(styleTag);

export default App;

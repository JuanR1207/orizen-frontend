// src/components/admin/Reporte.jsx
// Reporte del día: resumen de ventas, tiempos de cada proceso y productos más vendidos.
import { useCallback, useEffect, useState } from 'react'
import { api } from '../../api'
import EstadoBadge from '../EstadoBadge'
import { duracion, hoyBogota, NOMBRE_ESTADO, pesos } from '../../utils'

const NOMBRE_PROCESO = {
  PREPARACION: 'Preparación',
  EMPAQUETADO: 'Empaquetado',
  TRANSITO: 'Tránsito',
}

export default function Reporte() {
  const [fecha, setFecha] = useState(hoyBogota)
  const [resumen, setResumen] = useState(null)
  const [tiempos, setTiempos] = useState([])
  const [top, setTop] = useState([])
  const [cargando, setCargando] = useState(false)
  const [error, setError] = useState('')

  const cargar = useCallback(async () => {
    setCargando(true)
    setError('')
    try {
      // Los tres reportes se piden a la vez
      const [r, t, p] = await Promise.all([
        api(`/reports/daily-summary?fecha=${fecha}`),
        api(`/reports/process-times?fecha=${fecha}`),
        api(`/reports/top-products?fecha=${fecha}&limite=5`),
      ])
      setResumen(r)
      setTiempos(t)
      setTop(p)
    } catch (err) {
      setError(err.message)
    } finally {
      setCargando(false)
    }
  }, [fecha])

  // Se recarga solo al cambiar la fecha
  useEffect(() => {
    cargar()
  }, [cargar])

  const maxUnidades = Math.max(1, ...top.map((p) => p.unidades))

  return (
    <div className="pila">
      <div className="fila">
        <label>
          Fecha
          <input type="date" value={fecha} onChange={(e) => e.target.value && setFecha(e.target.value)} />
        </label>
        <button className="btn" style={{ alignSelf: 'flex-end' }} disabled={cargando} onClick={cargar}>
          {cargando ? 'Cargando…' : 'Actualizar'}
        </button>
      </div>
      {error && <p className="error">{error}</p>}

      {/* Números grandes del día */}
      {resumen && (
        <>
          <div className="grid-3">
            <Cifra titulo="Pedidos" valor={resumen.total_pedidos} />
            <Cifra titulo="Ventas" valor={pesos(resumen.ventas)} />
            <Cifra titulo="Ticket promedio" valor={pesos(resumen.ticket_promedio)} />
          </div>
          <div className="card fila">
            {Object.keys(NOMBRE_ESTADO).map((estado) => (
              <span key={estado} className="fila" style={{ gap: 6 }}>
                <EstadoBadge estado={estado} />
                <b>{resumen.pedidos_por_estado?.[estado] ?? 0}</b>
              </span>
            ))}
          </div>
        </>
      )}

      <div className="grid-2">
        {/* Tiempos de cada etapa */}
        <section className="card">
          <h3>Tiempos por proceso</h3>
          {tiempos.length === 0 ? (
            <p className="muted">Sin cronómetros cerrados en esta fecha.</p>
          ) : (
            <table className="tabla">
              <thead>
                <tr>
                  <th>Proceso</th>
                  <th>Cant.</th>
                  <th>Promedio</th>
                  <th>Mín.</th>
                  <th>Máx.</th>
                </tr>
              </thead>
              <tbody>
                {tiempos.map((t) => (
                  <tr key={t.nombre_proceso}>
                    <td>{NOMBRE_PROCESO[t.nombre_proceso] ?? t.nombre_proceso}</td>
                    <td>{t.cantidad}</td>
                    <td><b>{duracion(t.promedio_segundos)}</b></td>
                    <td>{duracion(t.minimo_segundos)}</td>
                    <td>{duracion(t.maximo_segundos)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        {/* Más vendidos: barras con CSS, el ancho es proporcional a las unidades */}
        <section className="card">
          <h3>Más vendidos</h3>
          {top.length === 0 && <p className="muted">Sin ventas en esta fecha.</p>}
          <div className="pila">
            {top.map((p) => (
              <div key={p.producto_id} className="barra-fila">
                <div className="entre">
                  <span>{p.nombre}</span>
                  <span className="muted">
                    <b>{p.unidades}</b> und · {pesos(p.ingresos)}
                  </span>
                </div>
                <div className="barra">
                  <div className="barra-relleno" style={{ width: `${(p.unidades / maxUnidades) * 100}%` }} />
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  )
}

function Cifra({ titulo, valor }) {
  return (
    <div className="card cifra">
      <span className="muted">{titulo}</span>
      <b>{valor}</b>
    </div>
  )
}

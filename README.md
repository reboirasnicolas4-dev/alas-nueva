# Alas de Libertad · app nueva (v2)

App nueva e independiente de la Comunidad Terapéutica Alas de Libertad. No usa ni modifica las apps actuales
(registro-k7x2, bitacora-m5w8, turnos-m4p8, despensa-q3n7) ni sus planillas.

- Sin paso de compilación: HTML, CSS y módulos de JavaScript.
- `js/logic/` cálculos (salidas, tratamiento) con pruebas: `npm test` compara contra la app actual en 20.000 casos.
- `js/data/store.js` hoy funciona en modo prueba con datos inventados; después se conecta a Firebase (proyecto nuevo).

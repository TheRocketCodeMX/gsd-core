<div align="center">

<img src="assets/rocket-code-gsd-banner.svg" alt="Rocket Code y GSD Core" width="820">

# GSD Core, mejorado por Rocket Code

**Todo lo que trae GSD Core, más las decisiones de ingeniería que van antes del código y las verificaciones que hacen que se cumplan.**

[English](README.md) · **Español** · [Português](README.pt-BR.md) · [简体中文](README.zh-CN.md) · [日本語](README.ja-JP.md) · [한국어](README.ko-KR.md)

[![npm version](https://img.shields.io/npm/v/%40therocketcode%2Fgsd-core?style=for-the-badge&logo=npm&logoColor=white&color=CB3837)](https://www.npmjs.com/package/@therocketcode/gsd-core)
[![Tests](https://img.shields.io/github/actions/workflow/status/TheRocketCodeMX/gsd-core/test.yml?branch=main&style=for-the-badge&logo=github&label=Tests)](https://github.com/TheRocketCodeMX/gsd-core/actions/workflows/test.yml)
[![License](https://img.shields.io/badge/license-MIT-blue?style=for-the-badge)](LICENSE)

</div>

---

## Qué es este proyecto

[GSD Core](https://github.com/open-gsd/gsd-core) guía a los agentes de programación con IA por un ciclo fijo: discutir, planear, ejecutar, verificar, entregar. El trabajo pesado corre en sesiones nuevas, para que la calidad no baje conforme crece la conversación.

**Este es un fork mejorado, mantenido por [Rocket Code](https://github.com/TheRocketCodeMX).** Integramos completas las versiones del proyecto original y luego agregamos lo que necesitamos para crear y mantener software en producción. Esta versión se basa en GSD Core **v1.25.0**. Es un proyecto independiente, no afiliado al equipo de GSD Core.

## Qué agregamos

| | GSD Core | Lo que agrega este fork |
|---|---|---|
| **Antes del código** | Preguntas, investigación, requisitos, roadmap | Decisiones de producto, dominio, arquitectura, seguridad, frontend, pruebas, infraestructura y CI/CD, cada una a la medida de tu proyecto |
| **Roadmap** | Se escribe al iniciar el proyecto | Se escribe después de esas decisiones, para que las fases las sigan |
| **Planeación** | Los planes se revisan contra el objetivo de la fase | Los planes también deben citar tus decisiones; un script revisa las citas contra los archivos reales |
| **Código existente** | Un mapa del código | Cualquier estrategia corre por sí sola, sin configurar antes un proyecto. Lee las decisiones que tu equipo ya escribió y las deja donde están. Las reescrituras empiezan con un inventario, para que no se pierda ninguna funcionalidad |
| **Revisión** | Bugs, seguridad y calidad | El revisor también comprueba tus decisiones. Un control de acceso comentado en el código, o una lista que permite el acceso cuando está vacía, bloquea el cambio |
| **Verificación** | Pruebas y aceptación del usuario | El agente también prueba la funcionalidad como lo haría un usuario, cuando el proyecto lo permite, y registra la evidencia |
| **Pruebas y CI** | – | Mide cuánto cuesta en realidad cada cambio y si se integran cambios antes de que terminen sus pruebas. Reglas que evitan que la suite crezca sin límite |
| **Conocimiento** | Archivos del proyecto y de las fases | Datos vinculados al código del que salieron, que se vuelven a revisar por si hubo cambios. Recordatorios discretos para guardarlos, una verificación que encuentra notas desactualizadas y un respaldo privado opcional |
| **Aprendizaje** | – | `/gsd-learn` explica las ideas de ingeniería detrás de las decisiones |

**El principio detrás de todo: ni demasiada ingeniería ni muy poca.** Cada estrategia parte de una opción simple y solo sube de nivel por una razón concreta, que deja por escrito.

## Las estrategias

Corre las que tu proyecto necesite. Una herramienta pequeña se salta la mayoría, y los pasos omitidos quedan registrados para no volver a preguntarte.

| Comando | Qué decide | Qué escribe |
|---|---|---|
| `/gsd-discover-product` | Qué construir, para quién y por qué | `PRODUCT-BRIEF.md` |
| `/gsd-model-domain` | El vocabulario común; dónde está la complejidad real | `DOMAIN-MODEL.md` |
| `/gsd-recommend-architecture` | Cómo organizar el código y si conviene dividirlo en servicios | Un ADR |
| `/gsd-security-strategy` | Sensibilidad de los datos, permisos, controles requeridos | `SECURITY-STRATEGY.md` |
| `/gsd-frontend-architecture` | Estructura, estado, renderizado, sistema de diseño | `FRONTEND-ARCHITECTURE.md` |
| `/gsd-testing-strategy` | Qué probar, en qué nivel y qué no probar | `TEST-STRATEGY.md` |
| `/gsd-infrastructure-strategy` | Dónde corre y cuánto debería costar | `INFRA-STRATEGY.md` |
| `/gsd-cicd-strategy` | El pipeline más pequeño que sea suficiente | `CICD-STRATEGY.md` |

`/gsd-legacy-inventory` va primero cuando vas a reemplazar un sistema viejo. `/gsd-roadmap` convierte las decisiones en fases. Al final de cada hito, GSD revisa si las decisiones siguen siendo válidas.

**Cuando algo ya anda mal:**

| Tienes | Corre |
|---|---|
| Un pipeline lento, en rojo o caro | `/gsd-cicd-strategy --diagnose` encuentra la decisión que lo causa |
| Rutas que podrían estar abiertas | `/gsd-security-strategy` lista a qué se puede acceder y cómo protegerlo |
| Un agente que olvida cosas o se repite | `/gsd-context check` prueba si una sesión nueva podría continuar a partir de sus notas |
| Un proyecto que nadie usa | `/gsd-infrastructure-strategy --retire` planea un cierre seguro. GSD nunca borra nada por su cuenta |

## Primeros pasos

Necesitas Node.js 22 o más reciente.

```bash
npx -y @therocketcode/gsd-core@latest
```

El instalador te pregunta qué herramienta usas y si quieres instalar para un proyecto o para todos.

**Proyecto nuevo**

```
/gsd-new-project
```

Te pregunta sobre tu idea, recomienda qué estrategias vale la pena correr y después arma el roadmap.

**Proyecto existente**

```
/gsd-onboard
```

Mapea el código e incorpora los documentos que ya tienes. Si solo necesitas una decisión, corre esa estrategia directamente, por ejemplo `/gsd-testing-strategy`: funciona sin lo demás.

Después repite en cada fase: `/gsd-discuss-phase`, `/gsd-plan-phase`, `/gsd-execute-phase`, `/gsd-verify-work`, `/gsd-ship`. Si no sabes qué sigue, corre `/gsd-next`.

## Si ya usas GSD Core

Corre una vez el comando de instalación de arriba. Reemplaza los archivos de GSD con las versiones de este fork y, a partir de ahí, `/gsd-update` sigue a este fork. Tu carpeta `.planning/` sigue funcionando.

## Bueno saberlo

- **Herramientas compatibles:** el instalador cubre 19, entre ellas Claude Code, Codex, Copilot, Cursor, OpenCode y Windsurf. Claude Code es donde más lo usamos, y algunas funciones, como los recordatorios de contexto, dependen de lo que permite cada herramienta.
- **Tus notas siguen siendo tuyas.** Los respaldos son opcionales, van solo a un repositorio privado y se detienen si un archivo puede contener un secreto.
- **Las estrategias recomiendan; tú decides.** Puedes cambiar u omitir cualquiera.

## Documentación

- [Tu primer proyecto](docs/tutorials/your-first-project.md)
- [Cómo adoptar GSD en un código existente](docs/tutorials/onboarding-an-existing-codebase.md)
- [Cómo usar una estrategia en un proyecto existente](docs/how-to/use-a-strategy-on-an-existing-project.md)
- [Todos los comandos](docs/COMMANDS.md) · [Configuración](docs/CONFIGURATION.md) · [Cómo funciona](docs/explanation/the-phase-loop.md)
- [Qué cambió en cada versión](CHANGELOG.md)
- [Exactamente qué cambia este fork, archivo por archivo](docs/FORK-DELTA.md)

## Créditos y licencia

Construido sobre [GSD Core](https://github.com/open-gsd/gsd-core), obra de sus mantenedores y colaboradores. Si no necesitas lo que agregamos, usa el original.

MIT License. Consulta [LICENSE](LICENSE).

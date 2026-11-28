# АвтоЦена

Действующие документы: [рынки](docs/markets/README.md), [общие правила](docs/markets/contract.md), [текущий шаг](docs/markets/current.md).

**29.11.2026, 06:20, Asia/Krasnoyarsk.** [Выпуск Японии №50](https://github.com/jeep-jim/AvtoCena/actions/runs/46196707385) дошёл до активации, получил HTTP503 / operation_failed на первой обычной выдаче и подтверждённо откатился в05:44:50.720. Последний принятый runtime — **5b1e513dc9af3735e3b757c6fe7da763aa92837e**. Точный CI controller6ddda/runtimeba351 прошёл **1978 controller / 828 native**; живая приёмка не пройдена.

Причина503 не определена: сохранённые supplier records предшествуют запросу, а generic exception может потерять уже полученные receipts. CI024/31cde прошёл846native/1983controller, но остановился на точном формате409. Поправкаe4afe сохраняет прежние400/409;846/846native и1983/1983controller нового SHA прошли локально. Точный повторный CI ожидается. Stage/receipts привязаны к объекту ошибки, а не гарантированно к одному запросу. Точный CI и новый live-выпуск ожидаются. Формулы, принятый Китай, owner controls, source limits, функциональная приёмка и возврат сохраняются.

[Доказательства №50](docs/operations/2026-11-29-japan-release50-catalog-failure.json), [отдельный результат №49](docs/operations/2026-11-29-japan-release49-state-read-recovery.json), [текущий следующий шаг](docs/markets/current.md).

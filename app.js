const { MongoClient } = require('mongodb');
const dotenv = require('dotenv');
dotenv.config();

const uri = process.env.MONGODB_URI
const client = new MongoClient(uri);

const serversData = [
  { _id: 1, hostname: "srv-lnx-2.mecon.ar", ip: "10.0.0.15", role: "Database Server" },
  { _id: 2, hostname: "tebas2.mecon.gob.ar", ip: "10.0.0.16", role: "Virtual Machine" }
];

const logsData = [
  { _id: 101, server_id: 1, timestamp: new Date(), type: "error", service: "NetBackup", details: { status_code: 2074, message: "Disk volume is down" }, tags: ["backup", "storage", "critical"] },
  { _id: 102, server_id: 2, timestamp: new Date(), type: "error", service: "VMware vCenter", details: { status_code: "NBD_ERR", message: "Transport mode nbd failed" }, tags: ["virtualization", "network"] },
  { _id: 103, server_id: 1, timestamp: new Date(), type: "info", service: "NetBackup", details: { status_code: 0, message: "Backup successful" }, tags: ["backup"] }
];

const incidentsData = [
  { _id: 501, log_id: 101, server_id: 1, status: "open", assigned_to: "operadores@mecon.gov.ar", actions: [{ date: new Date(), note: "Revisando estado del volumen." }] }
];

const dbName = "syslog_tracker";
const serversColl = "servers";
const logsColl = "logs";
const incidentsColl = "incidents";

async function runMVP() {
    try {
        await client.connect();
        console.log("Conectado a MongoDB correctamente.");
        const db = client.db(dbName);

        await db.collection(serversColl).deleteMany({});
        await db.collection(logsColl).deleteMany({});
        await db.collection(incidentsColl).deleteMany({});
        await db.collection(serversColl).insertMany(serversData);
        await db.collection(logsColl).insertMany(logsData);
        await db.collection(incidentsColl).insertMany(incidentsData);

        const pipelineIncidentes = [
            { $lookup: { from: serversColl, localField: "server_id", foreignField: "_id", as: "server_info" } },
            { $unwind: "$server_info" },
            { $lookup: { from: logsColl, localField: "log_id", foreignField: "_id", as: "log_info" } },
            { $unwind: "$log_info" },
            { $project: { _id: 0, Incidente: "$_id", Estado: "$status", Asignado: "$assigned_to", Servidor: "$server_info.hostname", Servicio: "$log_info.service", Error: "$log_info.details.status_code" } }
        ];

        const pipelineErrores = [
            { $match: { type: "error" } },
            { $group: { _id: "$server_id", total_errores: { $sum: 1 }, servicios_afectados: { $addToSet: "$service" } } },
            { $lookup: { from: serversColl, localField: "_id", foreignField: "_id", as: "server_info" } },
            { $unwind: "$server_info" },
            { $sort: { total_errores: -1 } },
            { $project: { _id: 0, Servidor: "$server_info.hostname", Total_Alertas: "$total_errores", Servicios: "$servicios_afectados" } }
        ];

        const pipelineTags = [
            { $unwind: "$tags" },
            { $group: { _id: "$tags", apariciones: { $sum: 1 } } },
            { $sort: { apariciones: -1 } },
            { $limit: 5 },
            { $project: { _id: 0, Categoria_Tag: "$_id", Cantidad: "$apariciones" } }
        ];

        console.log("\n--- REPORTE DE INCIDENTES ---");
        console.table(await db.collection(incidentsColl).aggregate(pipelineIncidentes).toArray());

        console.log("\n--- ALERTAS CRÍTICAS POR SERVIDOR ---");
        console.table(await db.collection(logsColl).aggregate(pipelineErrores).toArray());

        console.log("\n--- TOP TAGS DE INFRAESTRUCTURA ---");
        console.table(await db.collection(logsColl).aggregate(pipelineTags).toArray());

    } catch (error) {
        console.error("Error:", error);
    } finally {
        await client.close();
    }
}

runMVP();
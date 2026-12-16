import { prisma } from "../lib/prisma";
import { cloudinary } from "../lib/cloudinary";
import { AppError } from "../error-handling/app.error";

type UploadedImage = {
    secure_url: string;
    public_id: string;
};

function uploadImage(
    file: Express.Multer.File,
    reportID: number
): Promise<UploadedImage> {
    return new Promise((resolve, reject) => {
        const stream = cloudinary.uploader.upload_stream(
            {
                folder: `ecosentry/after-photos/report-${reportID}`,
                resource_type: "image"
            },
            (error, result) => {
                if (error || !result) {
                    reject(error ?? new Error("Image upload failed."));
                    return;
                }
            
            resolve({
                secure_url: result.secure_url,
                public_id: result.public_id,
            });
            }
        )
            stream.end(file.buffer);
    });
}

export async function uploadAfterPhotos(reportID: number, userID: number, files: Express.Multer.File[]) {
    const association = await prisma.eco_Association.findUnique({
        where: {
            ID_User: userID,
        },
    })

    if (!association || !association.is_approved) {
    throw new AppError("Approved association required.", 403);
    }

    const report = await prisma.report.findUnique({
        where: {
            ID_Report: reportID,
        },
        include: {
            cleanup_action: {
                select: {
                    ID_User: true,
                },
            },
        },
    });

    if (report && report.report_status !== "Akcija u tijeku") {
    throw new AppError("Report is not in progress.", 400);
    }
    
    if (!report) {
    throw new AppError("Report not found.", 404);
    }

    if (!report.cleanup_action) {
    throw new AppError("Report not linked to action.", 400);
    }

    if (report.cleanup_action.ID_User !== userID) {
    throw new AppError("Not action owner.", 403);
    }

    let existingPhotos: string[] = [];

    if(report.photos_after){
        try{
            const parsed: unknown = JSON.parse(report.photos_after);

            if(!Array.isArray(parsed) || !parsed.every((photo) => typeof photo === "string")) {
                throw new Error();
            }

            existingPhotos = parsed;
        } catch {
            throw new AppError("Invalid existing photos.", 500);
        }
    }

     const uploadedImages: UploadedImage[] = [];

     try{
        for(const file of files) {
            const uploaded = await uploadImage(file, reportID);
            uploadedImages.push(uploaded);
        }

        const photoUrls = uploadedImages.map((image) => image.secure_url);

        const updatedReport = await prisma.report.update({
            where:{
                ID_Report: reportID,
            },
            data: {
                photos_after: JSON.stringify([
                    ...existingPhotos,
                    ...photoUrls,
                ]),
            },
            select: {
                ID_Report: true,
                photos_after: true,
                report_status: true,
            },
        });

        return updatedReport;
     } catch(error){
        await Promise.all(
            uploadedImages.map((image)=>
            cloudinary.uploader.destroy(image.public_id))
        );

        throw error;
     }
}
import { Request, Response } from "express";
import { uploadAfterPhotos as uploadAfterPhotosService } from "./after-photos.service";
import { AppError } from "../error-handling/app.error";


export async function uploadAfterPhotosController(req: Request, res: Response) {
    const userID = req.session.user?.id;
    
    if(!userID){
       throw new AppError("Authentication required.", 401);
    }
   
    const reportID = Number(req.params.reportId);

    if(!Number.isSafeInteger(reportID)||reportID<=0){
        throw new AppError("Invalid report ID.", 400);
    }

    const files = req.files as Express.Multer.File[] | undefined;

    if(!files || files.length === 0){
        throw new AppError("At least one photo is required.", 400);
    }

    try{
        const report = await uploadAfterPhotosService(reportID, userID, files);

        res.status(200).json({
        message: "Closure request submitted successfully.",
        report,
        });
    } catch(error) {
        if(error instanceof AppError) {
            throw new AppError(error.message, error.statusCode)
        }

        console.error("Failed to upload after photos:", error);
    }

    res.status(500).json({
      message: "Failed to upload photos.",
    });
}


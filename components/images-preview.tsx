/* eslint-disable @next/next/no-img-element */
"use client";
import { cn } from "@/lib/utils";
import React, { useState, useEffect } from "react";
import { motion, Variants } from "framer-motion";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { TransformComponent, TransformWrapper } from "react-zoom-pan-pinch";
import type { IViewComfyWorkflow } from "@/app/providers/view-comfy-provider";

export function PreviewOutputsImageGallery({
    viewComfyJSON
}: {
    viewComfyJSON: IViewComfyWorkflow
}) {
    const [image1, setImage1] = useState<string | null>(null);
    const [image2, setImage2] = useState<string | null>(null);
    const [image3, setImage3] = useState<string | null>(null);
    const [activeImage, setActiveImage] = useState<string | null>(null);
    const [dialogOpen, setDialogOpen] = useState(false);
    const [first, setFirst] = useState<Variants | undefined>({});
    const [second, setSecond] = useState<Variants | undefined>({});

    useEffect(() => {
        let images = [];
        if (viewComfyJSON.previewImages) {
            images = viewComfyJSON.previewImages.filter((image) => !!image);
            if (images.length === 1) {
                setImage1(images[0]);
                setImage2(null);
                setImage3(null);
            } else if (images.length === 2) {
                setImage1(images[0]);
                setImage2(null);
                setImage3(images[1]);
            } else if (images.length === 3) {
                setImage1(images[0]);
                setImage2(images[1]);
                setImage3(images[2]);
            }
        }

        setFirst({
            initial: {
                x: images.length === 1 ? 0 : 20,
                rotate: images.length === 1 ? 0 : -5,
            },
            hover: {
                x: 0,
                rotate: 0,
            },
        });
        setSecond({
            initial: {
                x: -20,
                rotate: 5,
            },
            hover: {
                x: 0,
                rotate: 0,
            },
        });
    }, [viewComfyJSON]);

    return (
        <>
            <motion.div
                initial="initial"
                animate="animate"
                whileHover="hover"
                className="grid w-full min-h-[10rem] grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 items-center justify-center p-4 bg-muted/40 rounded-lg"
            >
                {(image1) && (
                    <motion.div
                        variants={first}
                        className="rounded-md flex items-center justify-center overflow-hidden h-full max-h-[605px] cursor-zoom-in"
                        onClick={() => {
                            setActiveImage(image1);
                            setDialogOpen(true);
                        }}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                                setActiveImage(image1);
                                setDialogOpen(true);
                            }
                        }}
                    >
                        <img
                            src={image1}
                            alt="avatar"
                            className={cn("w-full h-full max-h-[605px] object-contain rounded-md transition-all hover:scale-105 bg-background")}
                            onError={() => {
                                setImage1(null);
                            }}
                        />
                    </motion.div>
                )}
                {(image2) && (
                    <motion.div
                        className="relative z-20 rounded-md flex items-center justify-center overflow-hidden h-full max-h-[605px] cursor-zoom-in"
                        onClick={() => {
                            setActiveImage(image2);
                            setDialogOpen(true);
                        }}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                                setActiveImage(image2);
                                setDialogOpen(true);
                            }
                        }}
                    >
                        <img
                            src={image2}
                            alt="avatar"
                            className={cn("w-full h-full max-h-[605px] object-contain rounded-md transition-all hover:scale-105 bg-background")}
                            onError={() => {
                                setImage2(null);
                            }}
                        />
                    </motion.div>
                )}
                {(image3) && (
                    <motion.div
                        variants={second}
                        className="rounded-md flex items-center justify-center overflow-hidden h-full max-h-[605px] cursor-zoom-in"
                        onClick={() => {
                            setActiveImage(image3);
                            setDialogOpen(true);
                        }}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                                setActiveImage(image3);
                                setDialogOpen(true);
                            }
                        }}
                    >
                        <img
                            src={image3}
                            alt="avatar"
                            className={cn("w-full h-full max-h-[605px] object-contain rounded-md transition-all hover:scale-105 bg-background")}
                            onError={() => {
                                setImage3(null);
                            }}
                        />
                    </motion.div>
                )}
            </motion.div>
            {!(image1 ?? image2 ?? image3) && (
                <div className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 w-full text-center">
                    <span className="text-lg">
                        Click the Generate button to start.
                    </span>
                </div>
            )}
            <Dialog
                open={dialogOpen}
                onOpenChange={(open) => {
                    setDialogOpen(open);
                    if (!open) {
                        setActiveImage(null);
                    }
                }}
            >
                <DialogContent className="max-w-[95vw] max-h-[95vh] border-0 p-0 bg-transparent shadow-none">
                    <div className="flex items-center justify-center bg-background rounded-md max-h-[90vh] max-w-[90vw]">
                        {activeImage && (
                            <TransformWrapper
                                key={activeImage}
                                initialScale={1}
                                minScale={1}
                                maxScale={8}
                                wheel={{ step: 0.2 }}
                                doubleClick={{ mode: "zoomIn" }}
                                panning={{ disabled: false }}
                            >
                                <TransformComponent
                                    wrapperStyle={{
                                        width: "100%",
                                        height: "100%",
                                        display: "flex",
                                        alignItems: "center",
                                        justifyContent: "center",
                                    }}
                                >
                                    <img
                                        src={activeImage}
                                        alt="Preview full screen"
                                        className="max-h-[85vh] max-w-[90vw] object-contain rounded-md"
                                    />
                                </TransformComponent>
                            </TransformWrapper>
                        )}
                    </div>
                </DialogContent>
            </Dialog>
        </>
    );
};
